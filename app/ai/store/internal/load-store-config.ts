import path from 'path';
import { ConfigService } from '../../../config/config.service';
export function resolveTraceStorePath(config: ConfigService): string {
  const value = config.get('ai.store.trace');
  if (value !== undefined && (typeof value !== 'string' || !value.trim())) throw new Error('ai.store.trace must be a non-empty path');
  return path.resolve(process.cwd(), (value as string | undefined) ?? '.kivora/trace');
}
export function resolveVectorStorePath(config: ConfigService): string {
  const setting = config.get('ai.store.vector');
  const value = typeof setting === 'string' ? setting : config.get('ai.store.vector.path');
  if (typeof value !== 'string' || !value.trim()) throw new Error('ai.store.vector.path must be a non-empty path');
  return path.resolve(process.cwd(), value);
}
export function resolveRagFixturesPath(config: ConfigService): string {
  const value = config.get('ai.store.vector.fixturesPath') ?? config.get('ai.rag.fixtures.path');
  if (typeof value !== 'string' || !value.trim()) throw new Error('RAG fixtures path must be configured');
  return path.resolve(process.cwd(), value);
}
