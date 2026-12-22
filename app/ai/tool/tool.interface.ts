import type { ModuleRef } from "@nestjs/core";
export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: InputSchema;
  source?: 'builtin' | 'mcp';
  execute(input: unknown ): Promise<unknown>;
}

export type BuiltinToolFactory = (deps: { moduleRef: ModuleRef }) => ToolDefinition;

export type InputSchema = Record<string, unknown>;
export type ToolProvider = ToolDefinition;
