import { DynamicStructuredTool } from '@langchain/core/tools';
import type { SkillDefinition, SkillContext } from '../../skill/skill.interface';
import type { ToolDefinition } from '../../tool/tool.interface';

export function adaptSkillTool(definition: SkillDefinition | ToolDefinition, context: SkillContext): DynamicStructuredTool {
  return new DynamicStructuredTool({
    name: definition.name,
    description: definition.description,
    schema: definition.inputSchema as any,
    func: async (input: unknown) => {
      const result = await (definition as SkillDefinition).execute(input, context);
      return typeof result === 'string' ? result : (JSON.stringify(result) ?? 'null');
    },
  });
}
