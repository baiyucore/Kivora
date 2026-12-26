import { createRequire } from 'module';
import path from 'path';
import { ChatOpenAI } from '@langchain/openai';
import type { ConfigService } from '../../../config/config.service';
import type { LlmProvider } from '../../contracts';

const runtimeRequire = createRequire(__filename);

export interface LlmModelConfig {
  provider?: string;
  baseURL?: string;
  model?: string;
  apiKey?: string;
  use?: LlmProvider | ((config: LlmModelConfig) => LlmProvider) | (new (config: LlmModelConfig) => LlmProvider) | string;
  [key: string]: unknown;
}

export interface LlmConfig { default?: string; defualt?: string; models: Record<string, LlmModelConfig> }

export type LlmProviderFactory = (config: LlmModelConfig) => LlmProvider;

export type ResolvedLlm =
  | { kind: 'langchain'; model: ChatOpenAI }
  | { kind: 'custom'; provider: LlmProvider };

function resolveModel(config: ConfigService, alias?: string): { name: string; model: LlmModelConfig } {
  const settings = config.get('ai.llm') as LlmConfig | undefined;
  const name = alias || settings?.default || settings?.defualt;
  const model = name && settings?.models?.[name];
  if (!model) throw new Error(`LLM model configuration not found: ${name || '(default)'}`);
  return { name, model };
}

function resolveUse(model: LlmModelConfig, name: string): LlmModelConfig['use'] {
  let implementation = model.use;
  if (typeof implementation === 'string') {
    const loaded = runtimeRequire(path.resolve(process.cwd(), implementation)) as { default?: LlmModelConfig['use'] } | LlmProvider;
    implementation = 'default' in loaded ? loaded.default : loaded as LlmProvider;
  }
  if (typeof implementation === 'string') throw new Error(`Invalid LLM provider for model: ${name}`);
  return implementation;
}

function instantiateCustom(implementation: Exclude<NonNullable<LlmModelConfig['use']>, string>, model: LlmModelConfig, name: string): LlmProvider {
  let provider: LlmProvider | undefined;
  if (typeof implementation === 'function') {
    const candidate = implementation as LlmProviderFactory & { prototype?: Partial<LlmProvider> };
    provider = candidate.prototype?.chat
      ? new (implementation as new (config: LlmModelConfig) => LlmProvider)(model)
      : candidate(model);
  } else if (implementation) {
    provider = implementation;
  }
  if (!provider || typeof provider.chat !== 'function' || typeof provider.stream !== 'function') {
    throw new Error(`LLM provider is missing or invalid for model: ${name}`);
  }
  return provider;
}

function createChatModel(model: LlmModelConfig): ChatOpenAI {
  const apiKey = model.apiKey;
  if (!apiKey || apiKey === 'xxxx') {
    throw new Error('LLM apiKey is missing or still the placeholder xxxx');
  }
  return new ChatOpenAI({
    apiKey,
    model: model.model,
    configuration: { baseURL: model.baseURL?.replace(/\/+$/, '') },
  });
}

export function resolveLlm(configService: ConfigService, modelName?: string): ResolvedLlm {
  const { name, model } = resolveModel(configService, modelName);
  const implementation = resolveUse(model, name);
  if (implementation) {
    return { kind: 'custom', provider: instantiateCustom(implementation as Exclude<NonNullable<LlmModelConfig['use']>, string>, model, name) };
  }
  if (model.provider === 'openai-compatible') {
    return { kind: 'langchain', model: createChatModel(model) };
  }
  throw new Error(`LLM provider is missing or invalid for model: ${name}`);
}
