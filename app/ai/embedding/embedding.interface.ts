export interface EmbeddingOptions {
  model?: string;
  signal?: AbortSignal;
}
export interface EmbeddingProvider {
  embed(texts: string[], context?: EmbeddingOptions): Promise<number[][]>;
}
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
