import type { AgentDefinition } from '../agent/agent.interface';
import type { EmbeddingProvider } from '../embedding/embedding.interface';
import type { GuardrailProvider } from '../guardrail/guardrail.interface';
import type { LlmProvider } from '../llm/llm.interface';
import type { SkillDefinition } from '../skill/skill.interface';
import type { StoreProvider } from '../store/store.interface';
import type { ToolProvider } from '../tool/tool.interface';
export interface AiContributionMap { llm: LlmProvider; embedding: EmbeddingProvider; store: StoreProvider; skill: SkillDefinition; tool: ToolProvider; agent: AgentDefinition; guardrail: GuardrailProvider }
export type AiContribution = { [K in keyof AiContributionMap]: { kind: K; name: string; implementation: AiContributionMap[K] } }[keyof AiContributionMap];
export interface AiRegistry { register(contribution: AiContribution): void; get<K extends keyof AiContributionMap>(kind: K, name: string): AiContributionMap[K] | undefined }
