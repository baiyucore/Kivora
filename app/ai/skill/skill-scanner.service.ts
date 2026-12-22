import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { sync as globSync } from 'glob';
import { createRequire } from 'module';
import path from 'path';
import type { SkillDefinition } from './skill.interface';

const runtimeRequire = createRequire(__filename);

@Injectable()
export class SkillScannerService implements OnModuleInit {
  private readonly logger = new Logger(SkillScannerService.name);
  private readonly skills = new Map<string, SkillDefinition>();

  onModuleInit(): void {
    this.scan();
  }

  scan(): void {
    const skills = new Map<string, SkillDefinition>();
    const files = globSync('**/*.skill.js', {
      cwd: path.resolve(process.cwd(), 'dist/skills'),
      absolute: true,
    }).sort();
    for (const file of files) {
      const exports = runtimeRequire(file) as Record<string, unknown>;
      for (const value of Object.values(exports)) {
        if (!value || typeof value !== 'object') continue;
        const skill = value as SkillDefinition;
        if (typeof skill.name !== 'string' || !skill.name ||
            typeof skill.description !== 'string' || !skill.inputSchema ||
            typeof skill.inputSchema !== 'object' || Array.isArray(skill.inputSchema) ||
            typeof skill.execute !== 'function') {
          throw new Error(`Invalid skill definition in ${file}`);
        }
        if (skills.has(skill.name)) throw new Error(`Duplicate skill: ${skill.name}`);
        skills.set(skill.name, skill);
      }
    }
    this.skills.clear();
    for (const [name, skill] of skills) this.skills.set(name, skill);
    this.logger.log(`Registered skills: ${Array.from(this.skills.keys()).join(', ') || '(none)'}`);
    this.logger.log(`Tools payload: ${JSON.stringify(this.toToolsPayload())}`);
  }

  get(name: string): SkillDefinition | undefined {
    return this.skills.get(name);
  }

  toToolsPayload() {
    return Array.from(this.skills.values(), ({ name, description, inputSchema }) => ({
      type: 'function' as const,
      function: { name, description, parameters: inputSchema },
    }));
  }
}
