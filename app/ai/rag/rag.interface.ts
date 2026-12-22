import type { ToolDefinition } from "../tool/tool.interface";
export interface RagChunkOptions {
  size: number;
  overlap?: number;
}
export interface RagOptions {
  chunk?: RagChunkOptions;
  topK?: number;
  tool?: ToolDefinition;
}
export interface RetrievalSource {
  id: string;
  content: string;
  source?: string;
  score?: number;
  metadata?: Record<string, unknown>;
}
