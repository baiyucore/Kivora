import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { TraceRecord } from '../../trace/trace.interface';
import type { TraceStore } from '../store.interface';

export class FileTraceStore implements TraceStore {
  constructor(private readonly rootDir: string) {}
  private file(runId: string): string {
    if (!/^[a-zA-Z0-9_-]+$/.test(runId)) throw new Error('Invalid runId');
    return path.join(this.rootDir, `${runId}.json`);
  }
  async save(record: TraceRecord): Promise<void> {
    const file = this.file(record.runId);
    await fs.mkdir(this.rootDir, { recursive: true });
    const temp = `${file}.${randomUUID()}.tmp`;
    try { await fs.writeFile(temp, JSON.stringify(record), 'utf8'); await fs.rename(temp, file); }
    finally { await fs.unlink(temp).catch(() => undefined); }
  }
  async load(runId: string): Promise<TraceRecord | undefined> {
    try { return JSON.parse(await fs.readFile(this.file(runId), 'utf8')) as TraceRecord; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
  }
}
