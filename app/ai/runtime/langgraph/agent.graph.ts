import { END, START, StateGraph } from '@langchain/langgraph';
import { AgentState, type AgentStateValue } from './agent.state';

export const graphNodes = ['plan', 'execute', 'observe'] as const;
export const graphEdges = [
  { from: '__start__', to: 'plan' },
  { from: 'plan', to: 'execute', condition: 'toolCalls' },
  { from: 'plan', to: '__end__', condition: 'finalAnswer' },
  { from: 'execute', to: 'observe' },
  { from: 'observe', to: 'plan' },
];

export function createAgentGraph(nodes: {
  plan: (state: AgentStateValue) => Promise<Partial<AgentStateValue>>;
  execute: (state: AgentStateValue) => Promise<Partial<AgentStateValue>>;
  observe: (state: AgentStateValue) => Promise<Partial<AgentStateValue>>;
}) {
  return new StateGraph(AgentState)
    .addNode('plan', nodes.plan)
    .addNode('execute', nodes.execute)
    .addNode('observe', nodes.observe)
    .addEdge(START, 'plan')
    .addConditionalEdges('plan', state => state.planned!.action.type === 'final' ? END : 'execute', [END, 'execute'])
    .addEdge('execute', 'observe')
    .addEdge('observe', 'plan')
    .compile();
}
