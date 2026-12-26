import type { RunEvent, RunResult, RunStep } from '../contracts';
export interface TraceRecord { runId: string; agentName: string; status: 'running' | 'completed' | 'failed' | 'cancelled' | 'blocked'; events: RunEvent[]; steps: RunStep[]; result?: RunResult }
