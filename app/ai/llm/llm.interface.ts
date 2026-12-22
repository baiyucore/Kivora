export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
}

export interface LlmChatOptions {
  model?: string;
  tools?: unknown[];
  stream?: boolean;
  signal?: AbortSignal;
}

export type LlmStreamChunk =
  | { type: 'text'; text: string }
  | { type: 'tool_call'; index: number; id?: string; name?: string; arguments?: string };

export interface LlmProvider {
  chat(messages: LlmMessage[], options: LlmChatOptions): Promise<LlmMessage>;
  stream(messages: LlmMessage[], options: LlmChatOptions): AsyncIterable<string>;
  streamMessage?(messages: LlmMessage[], options: LlmChatOptions): AsyncIterable<LlmStreamChunk>;
}

export interface LlmModelConfig {
  provider?: string;
  baseURL?: string;
  model?: string;
  apiKey?: string;
  use?: LlmProvider | ((config: LlmModelConfig) => LlmProvider) | (new (config: LlmModelConfig) => LlmProvider) | string;
  [key: string]: unknown;
}

export interface LlmConfig { default?: string; defualt?: string; models: Record<string, LlmModelConfig> }
