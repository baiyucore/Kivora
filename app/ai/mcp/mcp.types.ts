import type { InputSchema } from '../tool/tool.interface';

export interface McpConfig { enabled: boolean; servers: McpServerConfig[] }
export interface McpServerConfig {
  name: string;
  timeoutMs?: number;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;
  url?: string;
  headers?: Record<string, string>;
}
export interface McpToolDescriptor {
  name: string;
  description?: string;
  inputSchema: InputSchema;
}
