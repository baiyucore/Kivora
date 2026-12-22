import { Annotation } from '@langchain/langgraph';
import type { LlmMessage } from '../../llm/llm.interface';
import type { PlanResult, RunStep } from '../../runtime/runtime.types';

export const AgentState = Annotation.Root({
  messages: Annotation<LlmMessage[]>,
  iteration: Annotation<number>,
  planned: Annotation<PlanResult | undefined>,
  observations: Annotation<Array<{ toolCallId: string; content: string; step: RunStep }>>,
  output: Annotation<string | undefined>,
});
export type AgentStateValue = typeof AgentState.State;
