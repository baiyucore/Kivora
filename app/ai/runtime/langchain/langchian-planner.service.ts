import { Injectable } from '@nestjs/common';
import { RunnableLambda } from '@langchain/core/runnables';
import type { DynamicStructuredTool } from '@langchain/core/tools';
import {
  AIMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
  type BaseMessage,
} from '@langchain/core/messages';
import { randomUUID } from 'crypto';
import { ConfigService } from '../../../config/config.service';
import type { LlmMessage, PlanAction, PlanResult } from '../../contracts';
import { resolveLlm } from '../internal/load-llm-config';

function toolDefinitions(tools: DynamicStructuredTool[]) {
  return tools.map(tool => ({ type: 'function', function: {
    name: tool.name, description: tool.description, parameters: tool.schema,
  } }));
}

function toLangChainMessages(messages: LlmMessage[]): BaseMessage[] {
  return messages.map((message) => {
    if (message.role === 'system') return new SystemMessage(message.content);
    if (message.role === 'user') return new HumanMessage(message.content);
    if (message.role === 'tool') {
      return new ToolMessage({ content: message.content, tool_call_id: message.tool_call_id ?? '' });
    }
    return new AIMessage({
      content: message.content,
      tool_calls: message.tool_calls?.map((call) => ({
        id: call.id,
        name: call.function.name,
        args: parseArgs(call.function.arguments),
        type: 'tool_call' as const,
      })),
    });
  });
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function contentToString(content: unknown): string {
  if (typeof content === 'string') return content;
  if (content == null) return '';
  return JSON.stringify(content) ?? '';
}

function toLlmMessage(result: AIMessage): LlmMessage {
  const tool_calls = result.tool_calls?.length
    ? result.tool_calls.map((call, index) => ({
        id: call.id ?? `call_${index}`,
        type: 'function' as const,
        function: {
          name: call.name,
          arguments: typeof call.args === 'string' ? call.args : JSON.stringify(call.args ?? {}),
        },
      }))
    : undefined;
  return {
    role: 'assistant',
    content: contentToString(result.content),
    ...(tool_calls ? { tool_calls } : {}),
  };
}

function toPlanResult(response: LlmMessage): PlanResult {
  if (response.tool_calls?.length) {
    const calls = response.tool_calls.map((call) => {
      let input: unknown;
      let error: string | undefined;
      try {
        input = JSON.parse(call.function.arguments);
      } catch {
        error = 'Invalid JSON tool arguments';
      }
      return {
        action: {
          type: 'call' as const,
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
  let parsed: unknown;
  try {
    parsed = JSON.parse(response.content);
  } catch {
    /* ordinary final answer */
  }
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const value = parsed as Record<string, unknown>;
    if (
      (value.action === 'call' || value.type === 'call') &&
      typeof value.name === 'string'
    ) {
      const action: Extract<PlanAction, { type: 'call' }> = {
        type: 'call',
        name: value.name,
        input: value.input ?? {},
      };
      return { action, response, toolCallId: `call_${randomUUID()}` };
    }
    if (
      (value.action === 'final' || value.type === 'final') &&
      typeof value.output === 'string'
    ) {
      return { action: { type: 'final', output: value.output }, response };
    }
  }
  return {
    action: { type: 'final', output: response.content ?? '' },
    response,
  };
}

@Injectable()
export class LangChainPlannerService {
  constructor(private readonly config: ConfigService) {}

  bindTools(tools: DynamicStructuredTool[], model?: string) {
    const resolved = resolveLlm(this.config, model);
    const definitions = toolDefinitions(tools);
    if (resolved.kind === 'langchain') {
      const bound = resolved.model.bindTools(tools);
      return RunnableLambda.from(async (messages: LlmMessage[]) => {
        const result = await bound.invoke(toLangChainMessages(messages));
        return toPlanResult(toLlmMessage(result as AIMessage));
      });
    }
    return RunnableLambda.from(async (messages: LlmMessage[]) => {
      const response = await resolved.provider.chat(messages, { tools: definitions, model });
      return toPlanResult(response);
    });
  }

  plan(messages: LlmMessage[], tools: DynamicStructuredTool[], model?: string) {
    return this.bindTools(tools, model).invoke(messages);
  }

  async planStream(messages: LlmMessage[], tools: DynamicStructuredTool[], model: string | undefined, onDelta: (text: string) => void, signal?: AbortSignal) {
    const resolved = resolveLlm(this.config, model);
    const definitions = toolDefinitions(tools);
    if (resolved.kind === 'custom') {
      const chunks = resolved.provider.streamMessage?.(messages, { tools: definitions, model, signal });
      if (!chunks) {
        const plan = await this.plan(messages, tools, model);
        if (plan.action.type === 'final' && plan.action.output) onDelta(plan.action.output);
        return plan;
      }
      return this.consumeChunks(chunks, messages, tools, model, onDelta);
    }
    const bound = resolved.model.bindTools(tools);
    const stream = await bound.stream(toLangChainMessages(messages), signal ? { signal } : undefined);
    let content = '';
    let emitted = false;
    let buffered = true;
    const calls = new Map<number, { id: string; type: 'function'; function: { name: string; arguments: string } }>();
    for await (const chunk of stream) {
      const toolChunks = (chunk as { tool_call_chunks?: Array<{ index?: number; id?: string; name?: string; args?: string }> }).tool_call_chunks ?? [];
      for (const callChunk of toolChunks) {
        const index = callChunk.index ?? 0;
        const call = calls.get(index) ?? { id: '', type: 'function' as const, function: { name: '', arguments: '' } };
        if (callChunk.id) call.id += callChunk.id;
        if (callChunk.name) call.function.name += callChunk.name;
        if (callChunk.args) call.function.arguments += callChunk.args;
        calls.set(index, call);
      }
      const text = contentToString(chunk.content);
      if (text) {
        content += text;
        if (buffered && content.trimStart() && !content.trimStart().startsWith('{')) {
          buffered = false;
          if (!calls.size) { onDelta(content); emitted = true; }
        } else if (!buffered && !calls.size) {
          onDelta(text);
          emitted = true;
        }
      }
    }
    const response: LlmMessage = { role: 'assistant', content, ...(calls.size ? { tool_calls: [...calls.entries()].sort((a, b) => a[0] - b[0]).map(([, call]) => call) } : {}) };
    const plan = toPlanResult(response);
    if (!emitted && plan.action.type === 'final' && plan.action.output) onDelta(plan.action.output);
    return plan;
  }

  private async consumeChunks(
    chunks: AsyncIterable<{ type: string; text?: string; index?: number; id?: string; name?: string; arguments?: string }>,
    messages: LlmMessage[],
    tools: DynamicStructuredTool[],
    model: string | undefined,
    onDelta: (text: string) => void,
  ) {
    let content = '';
    let emitted = false;
    let buffered = true;
    const calls = new Map<number, { id: string; type: 'function'; function: { name: string; arguments: string } }>();
    for await (const chunk of chunks) {
      if (chunk.type === 'tool_call') {
        const call = calls.get(chunk.index ?? 0) ?? { id: '', type: 'function' as const, function: { name: '', arguments: '' } };
        if (chunk.id) call.id += chunk.id;
        if (chunk.name) call.function.name += chunk.name;
        if (chunk.arguments) call.function.arguments += chunk.arguments;
        calls.set(chunk.index ?? 0, call);
      } else {
        content += chunk.text ?? '';
        if (buffered && content.trimStart() && !content.trimStart().startsWith('{')) {
          buffered = false;
          if (!calls.size) { onDelta(content); emitted = true; }
        } else if (!buffered && !calls.size) {
          onDelta(chunk.text ?? '');
          emitted = true;
        }
      }
    }
    const response: LlmMessage = { role: 'assistant', content, ...(calls.size ? { tool_calls: [...calls.entries()].sort((a, b) => a[0] - b[0]).map(([, call]) => call) } : {}) };
    const plan = toPlanResult(response);
    if (!emitted && plan.action.type === 'final' && plan.action.output) onDelta(plan.action.output);
    return plan;
  }
}
