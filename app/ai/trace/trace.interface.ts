import type { RunEvent, RunResult, RunStep } from '../runtime/runtime.types';
export interface TraceRecord { runId: string; agentName: string; status: 'running' | 'completed' | 'failed' | 'cancelled' | 'blocked'; events: RunEvent[]; steps: RunStep[]; result?: RunResult }
