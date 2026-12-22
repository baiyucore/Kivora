import type { ConfigService } from '../../../config/config.service';

export function resolveMaxIterations(config: ConfigService): number {
  const value = config.get('ai.runtime.maxIterations');
  if (value === undefined || value === null) return 5;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new Error('ai.runtime.maxIterations must be a positive integer');
  }
  return value;
}
