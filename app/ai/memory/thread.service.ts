import { Injectable } from "@nestjs/common";
import { randomUUID } from "crypto";
import { ConfigService } from "../../config/config.service";
import type { LlmMessage } from "../llm/llm.interface";
import { CheckpointService } from "./checkpoint.service";
import { resolveMemoryMaxTurns } from "./internal/load-memory-config";

@Injectable()
export class ThreadService {
  constructor(
    private readonly checkpoints: CheckpointService,
    private readonly config: ConfigService,
  ) {}
  createThread(): string {
    return randomUUID();
  }
  ensureThread(threadId?: string): string {
    return threadId ?? this.createThread();
  }
  truncate(
    messages: LlmMessage[],
    maxTurns = resolveMemoryMaxTurns(this.config),
  ): LlmMessage[] {
    if (!Number.isSafeInteger(maxTurns) || maxTurns < 1)
      throw new Error("maxTurns must be a positive integer");
    return messages.slice(-maxTurns * 2);
  }
  async buildContextMessages(threadId: string): Promise<LlmMessage[]> {
    return this.truncate(
      (await this.checkpoints.load(threadId))?.messages ?? [],
    );
  }
  async appendTurn(
    threadId: string,
    user: string,
    assistant: string,
  ): Promise<void> {
    const messages = await this.buildContextMessages(threadId);
    messages.push(
      { role: "user", content: user },
      { role: "assistant", content: assistant },
    );
    await this.checkpoints.save({
      threadId,
      messages: this.truncate(messages),
      updatedAt: new Date().toISOString(),
    });
  }
}
