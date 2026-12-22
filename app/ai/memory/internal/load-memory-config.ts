import path from "path";
import { ConfigService } from "../../../config/config.service";

export function resolveMemoryPath(config: ConfigService): string {
  const value = config.get("ai.store.memory.path");
  if (typeof value !== "string" || !value.trim())
    throw new Error("ai.store.memory.path must be a non-empty path");
  return path.resolve(process.cwd(), value);
}

export function resolveMemoryMaxTurns(config: ConfigService): number {
  const value = config.get("ai.store.memory.maxTurns") ?? 20;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1)
    throw new Error("ai.store.memory.maxTurns must be a positive integer");
  return value;
}
