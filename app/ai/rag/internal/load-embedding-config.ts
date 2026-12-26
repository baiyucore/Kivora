import { createRequire } from "module";
import path from "path";
import { OpenAIEmbeddings } from "@langchain/openai";
import type { ConfigService } from "../../../config/config.service";
import type { EmbeddingProvider } from "../../contracts";

const runtimeRequire = createRequire(__filename);

export interface EmbeddingModelConfig {
  provider?: string;
  baseURL?: string;
  model?: string;
  apiKey?: string;
  batchSize?: number;
  retries?: number;
  use?:
    | EmbeddingProvider
    | ((config: EmbeddingModelConfig) => EmbeddingProvider)
    | (new (config: EmbeddingModelConfig) => EmbeddingProvider)
    | string;
}

export interface EmbeddingConfig {
  default?: string;
  defualt?: string;
  models: Record<string, EmbeddingModelConfig>;
}

export interface ResolvedEmbedder {
  embed(texts: string[]): Promise<number[][]>;
}

function resolveModel(config: ConfigService, alias?: string): { name: string; model: EmbeddingModelConfig } {
  const settings = config.get("ai.embedding") as EmbeddingConfig | undefined;
  const name = alias || settings?.default || settings?.defualt;
  const model = name && settings?.models?.[name];
  if (!model)
    throw new Error(
      `Embedding model configuration not found: ${name || "(default)"}`,
    );
  return { name, model };
}

function instantiateUse(model: EmbeddingModelConfig, name: string): EmbeddingProvider {
  let implementation = model.use;
  if (typeof implementation === "string") {
    const loaded = runtimeRequire(path.resolve(process.cwd(), implementation));
    implementation = loaded.default ?? loaded;
  }
  let provider: EmbeddingProvider | undefined;
  if (typeof implementation === "function") {
    const factory = implementation as ((
      config: EmbeddingModelConfig,
    ) => EmbeddingProvider) & { prototype?: Partial<EmbeddingProvider> };
    provider = factory.prototype?.embed
      ? new (implementation as new (
          config: EmbeddingModelConfig,
        ) => EmbeddingProvider)(model)
      : factory(model);
  } else if (typeof implementation === "object") provider = implementation;
  if (!provider || typeof provider.embed !== "function")
    throw new Error(
      `Embedding provider is missing or invalid for model: ${name}`,
    );
  return provider;
}

export function resolveEmbedder(
  configService: ConfigService,
  modelName?: string,
): ResolvedEmbedder {
  const { name, model } = resolveModel(configService, modelName);
  if (model.use) {
    const provider = instantiateUse(model, name);
    return { embed: (texts) => provider.embed(texts) };
  }
  if (model.provider === "openai-compatible") {
    const embeddings = new OpenAIEmbeddings({
      apiKey: model.apiKey,
      model: model.model,
      batchSize: model.batchSize,
      configuration: { baseURL: model.baseURL?.replace(/\/+$/, "") },
    });
    return { embed: (texts) => embeddings.embedDocuments(texts) };
  }
  throw new Error(
    `Embedding provider is missing or invalid for model: ${name}`,
  );
}
