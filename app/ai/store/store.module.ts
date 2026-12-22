import { Module } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import { MEMORY_STORE, TRACE_STORE, VECTOR_STORE, type MemoryStore } from './store.interface';
import { resolveMemoryPath } from '../memory/internal/load-memory-config';
import { FileMemoryStore } from './reference/file-memory.store';
import { resolveTraceStorePath, resolveVectorStorePath } from './internal/load-store-config';
import { FileTraceStore } from './reference/file-trace.store';
import { FileVectorStore } from './reference/file-vector.store';
@Module({
  providers: [
    { provide: MEMORY_STORE, useFactory: (config: ConfigService): MemoryStore => {
      const supplied = config.get('ai.store.memory.use') as MemoryStore | undefined;
      if (supplied !== undefined) {
        if (typeof supplied?.load !== 'function' || typeof supplied?.save !== 'function') throw new Error('ai.store.memory.use must implement load and save');
        return supplied;
      }
      let store: FileMemoryStore | undefined;
      const getStore = () => store ??= new FileMemoryStore(resolveMemoryPath(config));
      return { load: (id) => getStore().load(id), save: (checkpoint) => getStore().save(checkpoint) };
    }, inject: [ConfigService] },
    { provide: TRACE_STORE, useFactory: (config: ConfigService) => new FileTraceStore(resolveTraceStorePath(config)), inject: [ConfigService] },
    { provide: VECTOR_STORE, useFactory: (config: ConfigService) => {
      let store: FileVectorStore | undefined;
      const getStore = () => store ??= new FileVectorStore(resolveVectorStorePath(config));
      return { upsert: (...args: Parameters<FileVectorStore['upsert']>) => getStore().upsert(...args), query: (...args: Parameters<FileVectorStore['query']>) => getStore().query(...args) };
    }, inject: [ConfigService] },
  ],
  exports: [MEMORY_STORE, TRACE_STORE, VECTOR_STORE],
})
export class StoreModule {}
