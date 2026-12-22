import { Injectable } from "@nestjs/common";
import { SkillScannerService } from "../skill/skill-scanner.service";
import { ToolRegistryService } from "../tool/tool-registry.service";
import type { SkillContext } from "../skill/skill.interface";

@Injectable()
export class ExecutorService {
  constructor(
    private readonly skills: SkillScannerService,
    private readonly tools: ToolRegistryService,
  ) {}

  async execute(
    name: string,
    input: unknown,
    allowedSkills: string[],
    allowedTools: string[],
    context: SkillContext,
  ): Promise<unknown> {
    const skill = allowedSkills.includes(name)
      ? this.skills.get(name)
      : undefined;
    if (skill) return skill.execute(input, context);
    const tool = allowedTools.includes(name) ? this.tools.get(name) : undefined;
    if (tool) return tool.execute(input);
    throw new Error(`Unknown or unavailable skill/tool: ${name}`);
  }
}
