import type {
  LlmChatOptions,
  LlmMessage,
  LlmModelConfig,
  LlmProvider,
  LlmStreamChunk,
} from "../llm.interface";

export class OpenAiCompatibleProvider implements LlmProvider {
  constructor(private readonly config: LlmModelConfig) {}

  private async request(
    messages: LlmMessage[],
    options: LlmChatOptions,
    stream: boolean,
  ): Promise<Response> {
    const { baseURL, model, apiKey } = this.config;
    if (!baseURL || !model)
      throw new Error("Model baseURL and model are required");
    const response = await fetch(
      `${baseURL.replace(/\/+$/, "")}/chat/completions`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          messages,
          ...(options.tools ? { tools: options.tools } : {}),
          stream,
        }),
        signal: options.signal,
      },
    );
    if (!response.ok)
      throw new Error(`Model request failed with status ${response.status}`);
    return response;
  }

  async chat(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): Promise<LlmMessage> {
    const response = await this.request(messages, options, false);
    const data = (await response.json()) as {
      choices?: Array<{ message?: LlmMessage }>;
    };
    const message = data.choices?.[0]?.message;
    if (!message || message.role !== "assistant")
      throw new Error("Invalid model response");
    return {
      role: message.role,
      content: message.content ?? '',
      ...(message.tool_calls ? { tool_calls: message.tool_calls } : {}),
    };
  }

  async *stream(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): AsyncIterable<string> {
    for await (const chunk of this.streamMessage(messages, options)) {
      if (chunk.type === 'text') yield chunk.text;
    }
  }

  async *streamMessage(
    messages: LlmMessage[],
    options: LlmChatOptions,
  ): AsyncIterable<LlmStreamChunk> {
    const response = await this.request(messages, options, true);
    if (!response.body) throw new Error("Model response has no stream");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let done = false;
    try {
      while (true) {
        const chunk = await reader.read();
        buffer += decoder.decode(chunk.value, { stream: !chunk.done });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";
        if (chunk.done && buffer) {
          lines.push(buffer);
          buffer = "";
        }
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") {
            done = true;
            return;
          }
          if (!data) continue;
          const event = JSON.parse(data) as {
            choices?: Array<{ delta?: { content?: string | null; tool_calls?: Array<{ index: number; id?: string; function?: { name?: string; arguments?: string } }> } }>;
          };
          const delta = event.choices?.[0]?.delta;
          if (delta?.content) yield { type: 'text', text: delta.content };
          for (const call of delta?.tool_calls ?? []) {
            yield { type: 'tool_call', index: call.index, id: call.id, name: call.function?.name, arguments: call.function?.arguments };
          }
        }
        if (chunk.done) break;
      }
      if (!done) throw new Error("Model stream ended before completion");
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }
}
