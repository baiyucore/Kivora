import { createRequire } from "module";
import path from "path";
import type { ConfigService } from "../../../config/config.service";
import type {
  EmbeddingConfig,
  EmbeddingModelConfig,
  EmbeddingProvider,
} from "../embedding.interface";
import { OpenAiCompatibleEmbeddingProvider } from "../providers/openai-compatible";
const runtimeRequire = createRequire(__filename);
export function loadEmbeddingConfig(
  config: ConfigService,
  alias?: string,
): EmbeddingProvider {
  const settings = config.get("ai.embedding") as EmbeddingConfig | undefined;
  const name = alias || settings?.default || settings?.defualt;
  const model = name && settings?.models?.[name];
  if (!model)
    throw new Error(
      `Embedding model configuration not found: ${name || "(default)"}`,
    );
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
  else if (model.provider === "openai-compatible")
    provider = new OpenAiCompatibleEmbeddingProvider(model);
  if (!provider || typeof provider.embed !== "function")
    throw new Error(
      `Embedding provider is missing or invalid for model: ${name}`,
    );
  return provider;
}
