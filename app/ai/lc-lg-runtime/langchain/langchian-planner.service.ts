import { Injectable } from '@nestjs/common';
import { RunnableLambda } from '@langchain/core/runnables';
import type { DynamicStructuredTool } from '@langchain/core/tools';
import { LlmGateway } from '../../llm/llm.gateway';
import { PlannerService } from '../../runtime/planner.service';
import type { LlmMessage } from '../../llm/llm.interface';

@Injectable()
export class LangChainPlannerService {
  constructor(private readonly gateway: LlmGateway) {}

  bindTools(tools: DynamicStructuredTool[], model?: string) {
    const definitions = tools.map(tool => ({ type: 'function', function: {
      name: tool.name, description: tool.description, parameters: tool.schema,
    } }));
    const planner = new PlannerService(this.gateway);
    return RunnableLambda.from((messages: LlmMessage[]) => planner.plan(messages, definitions, model));
  }

  plan(messages: LlmMessage[], tools: DynamicStructuredTool[], model?: string) {
    return this.bindTools(tools, model).invoke(messages);
  }

  async planStream(messages: LlmMessage[], tools: DynamicStructuredTool[], model: string | undefined, onDelta: (text: string) => void, signal?: AbortSignal) {
    const definitions = tools.map(tool => ({ type: 'function', function: {
      name: tool.name, description: tool.description, parameters: tool.schema,
    } }));
    const chunks = this.gateway.streamMessage(messages, { tools: definitions, model, signal });
    if (!chunks) {
      const plan = await this.plan(messages, tools, model);
      if (plan.action.type === 'final' && plan.action.output) onDelta(plan.action.output);
      return plan;
    }
    let content = '';
    let emitted = false;
    let buffered = true;
    const calls = new Map<number, { id: string; type: 'function'; function: { name: string; arguments: string } }>();
    for await (const chunk of chunks) {
      if (chunk.type === 'tool_call') {
        const call = calls.get(chunk.index) ?? { id: '', type: 'function' as const, function: { name: '', arguments: '' } };
        if (chunk.id) call.id += chunk.id;
        if (chunk.name) call.function.name += chunk.name;
        if (chunk.arguments) call.function.arguments += chunk.arguments;
        calls.set(chunk.index, call);
      } else {
        content += chunk.text;
        // JSON fallback may describe a tool call rather than an answer.
        if (buffered && content.trimStart() && !content.trimStart().startsWith('{')) {
          buffered = false;
          if (!calls.size) { onDelta(content); emitted = true; }
        } else if (!buffered && !calls.size) {
          onDelta(chunk.text);
          emitted = true;
        }
      }
    }
    const response: LlmMessage = { role: 'assistant', content, ...(calls.size ? { tool_calls: [...calls.entries()].sort((a, b) => a[0] - b[0]).map(([, call]) => call) } : {}) };
    const planner = new PlannerService({ chat: async () => response } as unknown as LlmGateway);
    const plan = await planner.plan(messages, definitions, model);
    if (!emitted && plan.action.type === 'final' && plan.action.output) onDelta(plan.action.output);
    return plan;
  }

}
