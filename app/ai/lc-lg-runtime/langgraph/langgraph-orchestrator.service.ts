import { Injectable, NotFoundException, Optional } from "@nestjs/common";
import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { ConfigService } from "../../../config/config.service";
import { AgentScannerService } from "../../agent/agent-scanner.service";
import { SkillScannerService } from "../../skill/skill-scanner.service";
import { ToolRegistryService } from "../../tool/tool-registry.service";
import { ExecutorService } from "../../runtime/executor.service";
import { TraceService } from "../../trace/trace.service";
import { ThreadService } from "../../memory/thread.service";
import { GuardrailService } from "../../guardrail/guardrail.service";
import type { RunResult, RunStep } from "../../runtime/runtime.types";
import type { SkillContext } from "../../skill/skill.interface";
import type { LlmMessage } from "../../llm/llm.interface";
import { resolveMaxIterations } from "../internal/load-runtime-config";
import { adaptSkillTool } from "../langchain/skill-tool.adapter";
import { LangChainPlannerService } from "../langchain/langchian-planner.service";
import { createAgentGraph, graphEdges, graphNodes } from "./agent.graph";

@Injectable()
export class LangGraphOrchestratorService {
  constructor(
    private readonly agents: AgentScannerService,
    private readonly skills: SkillScannerService,
    private readonly tools: ToolRegistryService,
    private readonly planner: LangChainPlannerService,
    private readonly executor: ExecutorService,
    private readonly trace: TraceService,
    private readonly config: ConfigService,
    @Optional() private readonly threads?: ThreadService,
    @Optional() private readonly guardrail?: GuardrailService,
  ) {}

  graph() {
    return {
      nodes: [...graphNodes],
      edges: graphEdges.map((edge) => ({ ...edge })),
    };
  }

  async run(
    agentName: string,
    input: unknown,
    context: SkillContext = {},
    onStep?: (step: RunStep) => void,
    threadId?: string,
  ): Promise<RunResult> {
    return this.executeRun(agentName, input, context, onStep, threadId);
  }

  private async executeRun(
    agentName: string,
    input: unknown,
    context: SkillContext,
    onStep?: (step: RunStep) => void,
    threadId?: string,
    onDelta?: (text: string) => void,
    signal?: AbortSignal,
  ): Promise<RunResult> {
    const agent = this.agents.get(agentName);
    if (!agent) throw new NotFoundException(`Agent not found: ${agentName}`);
    const definitions = [
      ...agent.skills.map((name) => this.skills.get(name)),
      ...agent.tools.map((name) => this.tools.get(name)),
    ].filter((item): item is NonNullable<typeof item> => !!item);
    const names = new Set<string>();
    for (const item of definitions) {
      if (names.has(item.name))
        throw new Error(`Duplicate agent capability: ${item.name}`);
      names.add(item.name);
    }
    const tools = definitions.map((definition) =>
      adaptSkillTool(definition, context),
    );
    const prompt =
      agent.prompt ??
      (agent.promptFile
        ? await fs.readFile(
            path.resolve(process.cwd(), agent.promptFile),
            "utf8",
          )
        : "");
    const resolvedThreadId = this.threads?.ensureThread(threadId);
    const userMessage =
      typeof input === "string" ? input : (JSON.stringify(input) ?? "");
    const history = resolvedThreadId
      ? await this.threads!.buildContextMessages(resolvedThreadId)
      : [];
    const messages: LlmMessage[] = [
      {
        role: "system",
        content: `${prompt}\nIf native tool calls are unavailable, respond with JSON {"action":"call","name":"...","input":{}} to call a tool, or {"action":"final","output":"..."} to finish.`,
      },
      ...history,
      { role: "user", content: userMessage },
    ];
    const runId = randomUUID();
    const steps: RunStep[] = [];
    const addStep = async (step: RunStep) => {
      steps.push(step);
      await this.trace.addStep(runId, step);
      onStep?.(step);
    };
    await this.trace.createRun(runId, agent.name);
    try {
      const check = this.guardrail?.check(input);
      if (check && !check.safe) {
        await addStep({
          type: "guardrail",
          round: 0,
          output: { blocked: true, reason: check.reason },
        });
        const result = { runId, output: "抱歉，无法处理该请求。", steps };
        await this.trace.complete(result);
        return result;
      }
      const maxIterations = resolveMaxIterations(this.config);
      const graph = createAgentGraph({
        plan: async (state) => {
          if (state.iteration >= maxIterations)
            throw new Error(
              `Agent exceeded the maximum of ${maxIterations} rounds`,
            );
          const iteration = state.iteration + 1;
          const plan = onDelta
            ? await this.planner.planStream(state.messages, tools, agent.model, onDelta, signal)
            : await this.planner.plan(state.messages, tools, agent.model);
          await addStep({
            type: "plan",
            node: "plan",
            planner: "langchain",
            round: iteration,
          });
          if (plan.action.type === "final") {
            await addStep({
              type: "final",
              node: "plan",
              round: iteration,
              output: plan.action.output,
            });
            return { iteration, planned: plan, output: plan.action.output };
          }
          const calls = plan.calls ?? [
            { action: plan.action, toolCallId: plan.toolCallId! },
          ];
          const assistant = plan.response.tool_calls?.length
            ? plan.response
            : {
                ...plan.response,
                tool_calls: calls.map(({ action, toolCallId }) => ({
                  id: toolCallId,
                  type: "function" as const,
                  function: {
                    name: action.name,
                    arguments: JSON.stringify(action.input),
                  },
                })),
              };
          return {
            iteration,
            planned: plan,
            messages: [...state.messages, assistant],
          };
        },
        execute: async (state) => {
          const plan = state.planned!;
          if (plan.action.type !== "call")
            throw new Error("No tool calls to execute");
          const calls = plan.calls ?? [
            { action: plan.action, toolCallId: plan.toolCallId! },
          ];
          const observations = [];
          for (const { action, toolCallId } of calls) {
            let output: unknown;
            try {
              if (action.error) throw new Error(action.error);
              output = await this.executor.execute(
                action.name,
                action.input,
                agent.skills,
                agent.tools,
                context,
              );
            } catch (error) {
              output = {
                error: error instanceof Error ? error.message : String(error),
              };
            }
            const type =
              agent.skills.includes(action.name) && this.skills.get(action.name)
                ? "skill"
                : agent.tools.includes(action.name) &&
                    this.tools.get(action.name)
                  ? "tool"
                  : "observe";
            const step: RunStep = {
              type,
              node: "execute",
              round: state.iteration,
              name: action.name,
              ...(type === "tool" && this.tools.get(action.name)?.source
                ? { source: this.tools.get(action.name)!.source }
                : {}),
              input: action.input,
              output,
            };
            await addStep(step);
            observations.push({
              toolCallId,
              content:
                typeof output === "string"
                  ? output
                  : (JSON.stringify(output) ?? "null"),
              step,
            });
          }
          return { observations };
        },
        observe: async (state) => {
          await addStep({
            type: "observe",
            node: "observe",
            round: state.iteration,
          });
          return {
            messages: [
              ...state.messages,
              ...state.observations.map(({ toolCallId, content }) => ({
                role: "tool" as const,
                tool_call_id: toolCallId,
                content,
              })),
            ],
          };
        },
      });
      const state = await graph.invoke(
        {
          messages,
          iteration: 0,
          planned: undefined,
          observations: [],
          output: undefined,
        },
        { recursionLimit: maxIterations * 3 + 2 },
      );
      const result = { runId, output: state.output ?? "", steps };
      if (resolvedThreadId)
        await this.threads!.appendTurn(
          resolvedThreadId,
          userMessage,
          result.output,
        );
      await this.trace.complete(result);
      return result;
    } catch (error) {
      await this.trace.fail(
        runId,
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
  }

  runStream(
    agentName: string,
    input: unknown,
    context: SkillContext = {},
    onStep?: (step: RunStep) => void,
    threadId?: string,
    onDelta?: (text: string) => void,
    signal?: AbortSignal,
  ): Promise<RunResult> {
    return this.executeRun(agentName, input, context, onStep, threadId, onDelta ?? (() => {}), signal);
  }
}
