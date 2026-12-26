import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { AiAuthGuard } from "./auth/ai-auth.guard";
import type { AiAuthRequest } from "./auth/auth.interface";
import { ToolRegistryService } from "./tool/tool-registry.service";
import { LangGraphOrchestratorService } from "./runtime/langgraph/langgraph-orchestrator.service";
import { AgentScannerService } from "./agent/agent-scanner.service";
import { ThreadService } from "./memory/thread.service";

import { ConfigService } from "../config/config.service";

@Controller("api/ai")
@UseGuards(AiAuthGuard)
export class AiController {
  constructor(
    private readonly config: ConfigService,
    private readonly tools: ToolRegistryService,
    private readonly agents: AgentScannerService,
    private readonly orchestrator: LangGraphOrchestratorService,
    private readonly threads: ThreadService,
  ) {}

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
}
