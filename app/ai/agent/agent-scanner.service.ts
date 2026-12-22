import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { sync as globSync } from 'glob';
import { createRequire } from 'module';
import path from 'path';
import type { AgentDefinition } from './agent.interface';

const runtimeRequire = createRequire(__filename);

@Injectable()
export class AgentScannerService implements OnModuleInit {
  private readonly logger = new Logger(AgentScannerService.name);
  private readonly agents = new Map<string, AgentDefinition>();

  onModuleInit(): void { this.scan(); }

  scan(): void {
    const agents = new Map<string, AgentDefinition>();
    const files = globSync('**/*.agent.js', { cwd: path.resolve(process.cwd(), 'dist/agents'), absolute: true }).sort();
    for (const file of files) {
      const exports = runtimeRequire(file) as Record<string, unknown>;
      for (const value of Object.values(exports)) {
        if (!value || typeof value !== 'object') continue;
        const agent = value as AgentDefinition;
        if (typeof agent.name !== 'string' || !agent.name.trim() ||
            !Array.isArray(agent.skills) || !agent.skills.every(item => typeof item === 'string') ||
            !Array.isArray(agent.tools) || !agent.tools.every(item => typeof item === 'string') ||
            (['prompt', 'promptFile', 'model'] as const).some(key => agent[key] !== undefined && typeof agent[key] !== 'string')) {
          throw new Error(`Invalid agent definition in ${file}`);
        }
        if (agents.has(agent.name)) throw new Error(`Duplicate agent: ${agent.name}`);
        agents.set(agent.name, agent);
      }
    }
    this.agents.clear();
    for (const [name, agent] of agents) this.agents.set(name, agent);
    this.logger.log(`Registered agents: ${Array.from(this.agents.keys()).join(', ') || '(none)'}`);
  }

  get(name: string): AgentDefinition | undefined { return this.agents.get(name); }
  list(): AgentDefinition[] { return Array.from(this.agents.values()); }
}
