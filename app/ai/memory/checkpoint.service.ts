import { Inject, Injectable } from "@nestjs/common";
import {
  MEMORY_STORE,
  type MemoryStore,
  type ThreadCheckpoint,
} from "../store/store.interface";

@Injectable()
export class CheckpointService {
  constructor(@Inject(MEMORY_STORE) private readonly store: MemoryStore) {}
  load(threadId: string): Promise<ThreadCheckpoint | undefined> {
    return this.store.load(threadId);
  }
  save(checkpoint: ThreadCheckpoint): Promise<void> {
    return this.store.save(checkpoint);
  }
}
