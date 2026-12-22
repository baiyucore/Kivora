import { Injectable } from "@nestjs/common";
import { randomUUID } from "crypto";
import { LlmGateway } from "../llm/llm.gateway";
import type { LlmMessage } from "../llm/llm.interface";
import type { PlanAction, PlanResult } from "./runtime.types";

@Injectable()
export class PlannerService {
  constructor(private readonly gateway: LlmGateway) {}

  async plan(
    messages: LlmMessage[],
    tools: unknown[],
    model?: string,
  ): Promise<PlanResult> {
    const response = await this.gateway.chat(messages, { tools, model });
    if (response.tool_calls?.length) {
      const calls = response.tool_calls.map((call) => {
        let input: unknown;
        let error: string | undefined;
        try {
          input = JSON.parse(call.function.arguments);
        } catch {
          error = "Invalid JSON tool arguments";
        }
        return {
          action: {
            type: "call" as const,
            name: call.function.name,
            input,
            ...(error ? { error } : {}),
          },
          toolCallId: call.id,
        };
      });
      return {
        action: calls[0].action,
        response,
        toolCallId: calls[0].toolCallId,
        calls,
      };
    }
    // Providers without native tool calls can return the requested JSON action.
    let parsed: unknown;
    try {
      parsed = JSON.parse(response.content);
    } catch {
      /* ordinary final answer */
    }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const value = parsed as Record<string, unknown>;
      if (
        (value.action === "call" || value.type === "call") &&
        typeof value.name === "string"
      ) {
        const action: Extract<PlanAction, { type: "call" }> = {
          type: "call",
          name: value.name,
          input: value.input ?? {},
        };
        return { action, response, toolCallId: `call_${randomUUID()}` };
      }
      if (
        (value.action === "final" || value.type === "final") &&
        typeof value.output === "string"
      ) {
        return { action: { type: "final", output: value.output }, response };
      }
    }
    return {
      action: { type: "final", output: response.content ?? "" },
      response,
    };
  }
}
