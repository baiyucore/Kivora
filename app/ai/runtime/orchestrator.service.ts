import { Injectable, NotFoundException, Optional } from "@nestjs/common";
import { GuardrailService } from "../guardrail/guardrail.service";
import { ThreadService } from "../memory/thread.service";
import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { AgentScannerService } from "../agent/agent-scanner.service";
import { SkillScannerService } from "../skill/skill-scanner.service";
import { ToolRegistryService } from "../tool/tool-registry.service";
import { TraceService } from "../trace/trace.service";
import type { LlmMessage } from "../llm/llm.interface";
import type { RunResult, RunStep } from "./runtime.types";
import type { SkillContext } from "../skill/skill.interface";
import { ExecutorService } from "./executor.service";
import { PlannerService } from "./planner.service";
import { MAX_ITERATIONS } from "./runtime.types";

@Injectable()
export class OrchestratorService {
  constructor(
    private readonly agents: AgentScannerService,
    private readonly skills: SkillScannerService,
    private readonly tools: ToolRegistryService,
    private readonly planner: PlannerService,
    private readonly executor: ExecutorService,
    private readonly trace: TraceService,
    @Optional() private readonly threads?: ThreadService,
    @Optional() private readonly guardrail?: GuardrailService,
  ) {}

  async run(
    agentName: string,
    input: unknown,
    context: SkillContext = {},
    onStep?: (step: RunStep) => void,
    threadId?: string,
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
    const tools = definitions.map(({ name, description, inputSchema }) => ({
      type: "function",
      function: { name, description, parameters: inputSchema },
    }));
    const prompt =
      agent.prompt ??
      (agent.promptFile
        ? await fs.readFile(
            path.resolve(process.cwd(), agent.promptFile),
            "utf8",
          )
        : "");
    const resolvedThreadId = this.threads?.ensureThread(threadId);
    const userMessage = typeof input === "string" ? input : (JSON.stringify(input) ?? "");
    const history = resolvedThreadId ? await this.threads!.buildContextMessages(resolvedThreadId) : [];
    const messages: LlmMessage[] = [
      {
        role: "system",
        content: `${prompt}\nIf native tool calls are unavailable, respond with JSON {"action":"call","name":"...","input":{}} to call a tool, or {"action":"final","output":"..."} to finish.`,
      },
      ...history,
      {
        role: "user",
        content: userMessage,
      },
    ];
    const runId = randomUUID();
    const steps: RunStep[] = [];
    await this.trace.createRun(runId, agent.name);
    try {
      const check = this.guardrail?.check(input);
      if (check && !check.safe) {
        const step: RunStep = { type: "guardrail", round: 0, output: { blocked: true, reason: check.reason } };
        steps.push(step);
        await this.trace.addStep(runId, step);
        onStep?.(step);
        const result = { runId, output: "抱歉，无法处理该请求。", steps };
        await this.trace.complete(result);
        return result;
      }
      for (let round = 1; round <= MAX_ITERATIONS; round++) {
        const plan = await this.planner.plan(messages, tools, agent.model);
        if (plan.action.type === "final") {
          const step: RunStep = { type: "final", round, output: plan.action.output };
          steps.push(step);
          await this.trace.addStep(runId, step);
          onStep?.(step);
          const result = { runId, output: plan.action.output, steps };
          if (resolvedThreadId) await this.threads!.appendTurn(resolvedThreadId, userMessage, result.output);
          await this.trace.complete(result);
          return result;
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
        messages.push(assistant);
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
          const content =
            typeof output === "string"
              ? output
              : (JSON.stringify(output) ?? "null");
          messages.push({ role: "tool", tool_call_id: toolCallId, content });
          const type =
            agent.skills.includes(action.name) && this.skills.get(action.name)
              ? "skill"
              : agent.tools.includes(action.name) && this.tools.get(action.name)
                ? "tool"
                : "observe";
          const step: RunStep = {
            type,
            round,
            name: action.name,
            ...(type === "tool" && this.tools.get(action.name)?.source
              ? { source: this.tools.get(action.name)!.source }
              : {}),
            input: action.input,
            output,
          };
          steps.push(step);
          await this.trace.addStep(runId, step);
          onStep?.(step);
        }
      }
      throw new Error(`Agent exceeded the maximum of ${MAX_ITERATIONS} rounds`);
    } catch (error) {
      await this.trace.fail(
        runId,
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
  }
}
