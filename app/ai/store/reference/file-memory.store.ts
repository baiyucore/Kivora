import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import type { MemoryStore, ThreadCheckpoint } from '../store.interface';

export class FileMemoryStore implements MemoryStore {
  constructor(private readonly rootDir: string) {}
  private file(threadId: string): string {
    if (!/^[a-zA-Z0-9_-]+$/.test(threadId)) throw new Error('Invalid threadId');
    return path.join(this.rootDir, `${threadId}.json`);
  }
  async load(threadId: string): Promise<ThreadCheckpoint | undefined> {
    try { return JSON.parse(await fs.readFile(this.file(threadId), 'utf8')) as ThreadCheckpoint; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
  }
  async save(checkpoint: ThreadCheckpoint): Promise<void> {
    const file = this.file(checkpoint.threadId);
    await fs.mkdir(this.rootDir, { recursive: true });
    const temp = `${file}.${randomUUID()}.tmp`;
    try { await fs.writeFile(temp, JSON.stringify(checkpoint), 'utf8'); await fs.rename(temp, file); }
    finally { await fs.unlink(temp).catch(() => undefined); }
  }
}
