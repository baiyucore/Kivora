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

export interface EmbeddingOptions {
  model?: string;
  signal?: AbortSignal;
}
export interface EmbeddingProvider {
  embed(texts: string[], context?: EmbeddingOptions): Promise<number[][]>;
}

export interface RunStep {
  type: "plan" | "skill" | "tool" | "observe" | "final" | "guardrail";
  round: number;
  node?: "plan" | "execute" | "observe";
  planner?: "langchain";
  name?: string;
  source?: 'builtin' | 'mcp';
  input?: unknown;
  output?: unknown;
}
export interface RunResult {
  runId: string;
  output: string;
  steps: RunStep[];
}
export type RunEvent =
  | { type: "start"; data: { runId: string } }
  | { type: "delta"; data: { text: string } }
  | { type: "step"; data: RunStep }
  | { type: "done"; data: RunResult }
  | { type: "error"; data: { message: string; code?: string } };

export type Step = RunStep;
export type PlanAction =
  | { type: "final"; output: string }
  | { type: "call"; name: string; input: unknown; error?: string };
export interface PlanResult {
  action: PlanAction;
  response: LlmMessage;
  toolCallId?: string;
  calls?: Array<{
    action: Extract<PlanAction, { type: "call" }>;
    toolCallId: string;
  }>;
}
