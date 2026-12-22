import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { AiAuthGuard } from "./auth/ai-auth.guard";
import { LlmGateway } from "./llm/llm.gateway";
import { SkillScannerService } from "./skill/skill-scanner.service";
import type { AiAuthRequest } from "./auth/auth.interface";
import type { LlmMessage } from "./llm/llm.interface";
import { ToolRegistryService } from "./tool/tool-registry.service";
import { LangGraphOrchestratorService } from "./lc-lg-runtime/langgraph/langgraph-orchestrator.service";
import { AgentScannerService } from "./agent/agent-scanner.service";
import { ThreadService } from "./memory/thread.service";

import { RetrieverService } from "./rag/retriever.service";
import { ConfigService } from "../config/config.service";
import { resolveRagFixturesPath } from "./store/internal/load-store-config";

interface ChatBody {
  message?: string;
  messages?: LlmMessage[];
  model?: string;
  tools?: unknown[];
}

@Controller("api/ai")
@UseGuards(AiAuthGuard)
export class AiController {
  constructor(
    private readonly gateway: LlmGateway,
    private readonly retriever: RetrieverService,
    private readonly config: ConfigService,
    private readonly skills: SkillScannerService,
    private readonly tools: ToolRegistryService,
    private readonly agents: AgentScannerService,
    private readonly orchestrator: LangGraphOrchestratorService,
    private readonly threads: ThreadService,
  ) {}

  @Post("rag/ingest")
  async ingest(@Body() body?: { path?: unknown }) {
    if (
      body?.path !== undefined &&
      (typeof body.path !== "string" || !body.path.trim())
    )
      throw new BadRequestException("path must be a non-empty string");
    return this.retriever.ingestFromDirectory(
      (body?.path as string | undefined) ?? resolveRagFixturesPath(this.config),
    );
  }

  @Get("tool/list")
  listTools() {
    return this.tools
      .list()
      .map(({ name, description, inputSchema }) => ({
        name,
        description,
        inputSchema,
      }));
  }

  @Get("agent/list")
  listAgents() {
    return this.agents.list();
  }

  @Get("agent/graph")
  graph() {
    return this.orchestrator.graph();
  }

  private validateRun(body: {
    agent?: unknown;
    input?: unknown;
    threadId?: unknown;
  }): asserts body is { agent: string; input: unknown; threadId?: string } {
    if (
      !body ||
      typeof body.agent !== "string" ||
      !body.agent.trim() ||
      body.input === undefined
    ) {
      throw new BadRequestException("An agent and input are required");
    }
    if (body.threadId !== undefined && (typeof body.threadId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(body.threadId))) throw new BadRequestException("Invalid threadId");
  }

  @Post("agent/run")
  async runAgent(
    @Body() body: { agent?: unknown; input?: unknown; threadId?: unknown },
    @Req() request: AiAuthRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.validateRun(body);
    const threadId = this.threads.ensureThread(body.threadId);
    response.setHeader("X-Thread-Id", threadId);
    return this.orchestrator.run(body.agent, body.input, {
      identity: request.aiIdentity!,
    }, undefined, threadId);
  }

  @Post("agent/run/stream")
  async streamAgent(
    @Body() body: { agent?: unknown; input?: unknown; threadId?: unknown },
    @Req() request: AiAuthRequest & Request,
    @Res() response: Response,
  ): Promise<void> {
    this.validateRun(body);
    const threadId = this.threads.ensureThread(body.threadId);
    response.setHeader("X-Thread-Id", threadId);
    const abort = new AbortController();
    const cancel = () => abort.abort();
    request.once("aborted", cancel);
    response.once("close", cancel);
    const send = (event: string, data: unknown) => {
      if (!response.headersSent)
        response.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      if (!response.destroyed) response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    try {
      const result = await this.orchestrator.runStream(
        body.agent,
        body.input,
        { identity: request.aiIdentity! },
        (step) => send("step", step),
        threadId,
        (text) => send("delta", { text }),
        abort.signal,
      );
      if (!response.headersSent)
        response.set({
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
      response.end(`event: done\ndata: ${JSON.stringify(result)}\n\n`);
    } catch (error) {
      if (!response.headersSent) throw error;
      if (!response.destroyed) response.end(
        `event: error\ndata: ${JSON.stringify({ message: error instanceof Error ? error.message : String(error) })}\n\n`,
      );
    } finally {
      request.off("aborted", cancel);
      response.off("close", cancel);
    }
  }

  @Post("skill/:name/invoke")
  async invoke(
    @Param("name") name: string,
    @Body() body: { input?: unknown },
    @Req() request: AiAuthRequest,
  ): Promise<unknown> {
    if (!name.trim()) {
      throw new BadRequestException("A skill name is required");
    }
    const skill = this.skills.get(name);
    if (!skill) throw new NotFoundException("Skill not found");
    return skill.execute(body?.input, { identity: request.aiIdentity! });
  }

  private normalizeMessages(body: ChatBody): LlmMessage[] {
    if (!body || (body.message !== undefined && body.messages !== undefined)) {
      throw new BadRequestException("Provide either message or messages");
    }
    if (body.message !== undefined) {
      if (typeof body.message !== "string" || !body.message.trim()) {
        throw new BadRequestException("A non-empty message is required");
      }
    } else if (
      !Array.isArray(body.messages) ||
      !body.messages.length ||
      body.messages.some(
        (message) =>
          !message ||
          !["system", "user", "assistant", "tool"].includes(message.role) ||
          typeof message.content !== "string",
      )
    ) {
      throw new BadRequestException("A non-empty messages array is required");
    }
    if (
      (body.model !== undefined && typeof body.model !== "string") ||
      (body.tools !== undefined && !Array.isArray(body.tools))
    ) {
      throw new BadRequestException("Invalid chat options");
    }
    return body.message !== undefined
      ? [{ role: "user", content: body.message }]
      : body.messages!;
  }

  @Post("chat")
  async chat(@Body() body: ChatBody): Promise<{ output: string }> {
    const messages = this.normalizeMessages(body);
    const result = await this.gateway.chat(messages, {
      model: body.model,
      tools: body.tools,
    });
    return { output: result.content };
  }

  @Post("chat/stream")
  async stream(
    @Body() body: ChatBody,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const messages = this.normalizeMessages(body);
    const abort = new AbortController();
    const events = this.gateway.stream(messages, {
      model: body.model,
      tools: body.tools,
      signal: abort.signal,
    });
    const cancel = () => abort.abort();
    request.once("aborted", cancel);
    response.once("close", cancel);
    let output = "";
    try {
      for await (const text of events) {
        if (!response.headersSent)
          response.set({
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
          });
        output += text;
        response.write(`event: delta\ndata: ${JSON.stringify({ text })}\n\n`);
      }
      if (!response.headersSent)
        response.set({
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
      response.end(`event: done\ndata: ${JSON.stringify({ output })}\n\n`);
    } catch (error) {
      if (response.headersSent) {
        if (!response.destroyed)
          response.end(
            `event: error\ndata: ${JSON.stringify({ message: "Model stream failed" })}\n\n`,
          );
      } else throw error;
    } finally {
      request.off("aborted", cancel);
      response.off("close", cancel);
    }
  }
}
