import { Injectable, Logger } from '@nestjs/common';
import { ToolRegistryService } from '../tool/tool-registry.service';
import { McpLoader } from './mcp.loader';

@Injectable()
export class McpRegistryService {
  private readonly logger = new Logger(McpRegistryService.name);
  constructor(private readonly loader: McpLoader) {}

  async registerAll(registry: ToolRegistryService): Promise<void> {
    const servers = await this.loader.loadMcpConfig();
    const names = new Set(registry.list().map(tool => tool.name));
    for (const { tools } of servers) for (const tool of tools) {
      if (tool.source !== 'mcp') throw new Error(`Invalid MCP tool source: ${tool.name}`);
      if (names.has(tool.name)) throw new Error(`Duplicate tool: ${tool.name}`);
      names.add(tool.name);
    }
    for (const { server, tools } of servers) {
      for (const tool of tools) registry.register(tool);
      this.logger.log(`MCP server ${server}: ${tools.map(tool => tool.name).join(', ') || '(none)'}`);
    }
  }
}
