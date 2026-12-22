import type { ConfigService } from '../../../config/config.service';
import type { McpConfig } from '../mcp.types';

export function loadMcpConfig(config: ConfigService): McpConfig {
  const settings = config.get('ai.mcp') as Partial<McpConfig> | undefined;
  return { enabled: settings?.enabled ?? false, servers: settings?.servers ?? [] };
}
