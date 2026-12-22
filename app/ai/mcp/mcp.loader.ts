import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import type { ToolDefinition } from '../tool/tool.interface';
import { loadMcpConfig } from './internal/load-mcp-config';
import { McpClient } from './mcp.client';

export interface McpServerTools { server: string; tools: ToolDefinition[] }

@Injectable()
export class McpLoader implements OnModuleDestroy {
  private readonly clients: McpClient[] = [];
  constructor(private readonly config: ConfigService) {}

  async loadMcpConfig(): Promise<McpServerTools[]> {
    const { enabled, servers } = loadMcpConfig(this.config);
    if (!enabled || !servers.length) return [];
    const loaded: McpServerTools[] = [];
    try {
      for (const server of servers) {
        const client = new McpClient(server);
        this.clients.push(client);
        await client.connect();
        const descriptors = await client.listTools();
        loaded.push({ server: server.name, tools: descriptors.map(tool => ({
          name: tool.name,
          description: tool.description ?? '',
          inputSchema: tool.inputSchema,
          source: 'mcp',
          execute: (input: unknown) => client.callTool(tool.name, input),
        })) });
      }
      return loaded;
    } catch (error) { await this.onModuleDestroy(); throw error; }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.clients.splice(0).map(client => client.close()));
  }
}
