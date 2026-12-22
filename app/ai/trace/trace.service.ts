import { Inject, Injectable } from '@nestjs/common';
import { TRACE_STORE } from '../store/store.interface';
import type { TraceStore } from '../store/store.interface';
import type { RunStep, RunResult } from '../runtime/runtime.types';
import type { TraceRecord } from './trace.interface';

@Injectable()
export class TraceService {
  constructor(@Inject(TRACE_STORE) private readonly store: TraceStore) {}
  async createRun(runId: string, agentName: string): Promise<void> {
    await this.store.save({ runId, agentName, status: 'running', events: [], steps: [] });
  }
  async addStep(runId: string, step: RunStep): Promise<void> {
    const record = await this.require(runId);
    record.steps.push(step);
    record.events.push({ type: 'step', data: step });
    await this.store.save(record);
  }
  async complete(result: RunResult): Promise<void> {
    const record = await this.require(result.runId);
    record.status = 'completed'; record.result = result;
    record.events.push({ type: 'done', data: result });
    await this.store.save(record);
  }
  async fail(runId: string, message: string): Promise<void> {
    const record = await this.require(runId);
    record.status = 'failed'; record.events.push({ type: 'error', data: { message } });
    await this.store.save(record);
  }
  get(runId: string): Promise<TraceRecord | undefined> { return this.store.load(runId); }
  private async require(runId: string): Promise<TraceRecord> {
    const record = await this.store.load(runId);
    if (!record) throw new Error(`Trace not found: ${runId}`);
    return record;
  }
}
