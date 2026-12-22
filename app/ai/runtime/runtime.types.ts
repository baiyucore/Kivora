import type { LlmMessage } from "../llm/llm.interface";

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

export const MAX_ITERATIONS = 5;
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
