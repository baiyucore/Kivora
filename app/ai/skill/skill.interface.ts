export interface SkillDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  instructions?: string;
  execute(input: unknown, context: SkillContext): Promise<unknown>;
}
export interface SkillContext { identity?: import('../auth/auth.interface').AiIdentity }