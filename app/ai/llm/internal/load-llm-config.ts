import { createRequire } from 'module';
import path from 'path';
import type { ConfigService } from '../../../config/config.service';
import type { LlmConfig, LlmModelConfig, LlmProvider } from '../llm.interface';
import { OpenAiCompatibleProvider } from '../providers/openai-compatible';

const runtimeRequire = createRequire(__filename);
export type LlmProviderFactory = (config: LlmModelConfig) => LlmProvider;

export function loadLlmConfig(
  config: ConfigService,
  alias?: string,
): LlmProvider {
  const settings = config.get('ai.llm') as LlmConfig | undefined;
  const name = alias || settings?.default || settings?.defualt;
  const model = name && settings?.models?.[name];
  if (!model) throw new Error(`LLM model configuration not found: ${name || '(default)'}`);

  let implementation = model.use;
  if (typeof implementation === 'string') {
    const loaded = runtimeRequire(path.resolve(process.cwd(), implementation)) as { default?: LlmModelConfig['use'] } | LlmProvider;
    implementation = 'default' in loaded ? loaded.default : loaded as LlmProvider;
  }
  if (typeof implementation === 'string') throw new Error(`Invalid LLM provider for model: ${name}`);

  let provider: LlmProvider | undefined;
  if (typeof implementation === 'function') {
    const candidate = implementation as LlmProviderFactory & { prototype?: Partial<LlmProvider> };
    provider = candidate.prototype?.chat
      ? new (implementation as new (config: LlmModelConfig) => LlmProvider)(model)
      : candidate(model);
  } else if (implementation) {
    provider = implementation;
  } else if (model.provider === 'openai-compatible') {
    provider = new OpenAiCompatibleProvider(model);
  }
  if (!provider || typeof provider.chat !== 'function' || typeof provider.stream !== 'function') {
    throw new Error(`LLM provider is missing or invalid for model: ${name}`);
  }
  return provider;
}
