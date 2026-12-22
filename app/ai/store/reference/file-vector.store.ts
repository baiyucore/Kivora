import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { VectorMatch, VectorRecord, VectorStore } from '../store.interface';
export class FileVectorStore implements VectorStore {
  private pending: Promise<void> = Promise.resolve();
  constructor(private readonly rootDir: string) {}
  private get file(): string { return path.join(this.rootDir, 'vectors.json'); }
  private async read(): Promise<VectorRecord[]> {
    try { const records: unknown = JSON.parse(await fs.readFile(this.file, 'utf8')); if (!Array.isArray(records)) throw new Error('Invalid vector store'); return records as VectorRecord[]; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error; }
  }
  async upsert(records: VectorRecord[], options: { replaceSources?: string[] } = {}): Promise<void> {
    const write = this.pending.then(async () => {
      const replaced = new Set(options.replaceSources ?? []);
      const all = new Map((await this.read()).filter(record => !replaced.has(record.source)).map(record => [record.id, record]));
      for (const record of records) all.set(record.id, record);
      await fs.mkdir(this.rootDir, { recursive: true });
      const temp = `${this.file}.${randomUUID()}.tmp`;
      try { await fs.writeFile(temp, JSON.stringify([...all.values()]), 'utf8'); await fs.rename(temp, this.file); }
      finally { await fs.unlink(temp).catch(() => undefined); }
    });
    this.pending = write.catch(() => undefined);
    await write;
  }
  async query(vector: number[], topK: number): Promise<VectorMatch[]> {
    await this.pending;
    const norm = Math.sqrt(vector.reduce((sum, n) => sum + n * n, 0));
    return (await this.read()).map(record => {
      if (record.vector.length !== vector.length) throw new Error('Vector dimensions do not match');
      const other = Math.sqrt(record.vector.reduce((sum, n) => sum + n * n, 0));
      const score = norm && other ? record.vector.reduce((sum, n, i) => sum + n * vector[i], 0) / (norm * other) : 0;
      return { ...record, score };
    }).sort((a, b) => b.score - a.score).slice(0, topK);
  }
}
