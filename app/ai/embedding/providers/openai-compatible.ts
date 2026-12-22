import type {
  EmbeddingModelConfig,
  EmbeddingOptions,
  EmbeddingProvider,
} from "../embedding.interface";
export class OpenAiCompatibleEmbeddingProvider implements EmbeddingProvider {
  constructor(private readonly config: EmbeddingModelConfig) {}
  async embed(
    texts: string[],
    options: EmbeddingOptions = {},
  ): Promise<number[][]> {
    const { baseURL, model, apiKey, batchSize = 32, retries = 2 } = this.config;
    if (!baseURL || !model)
      throw new Error("Embedding baseURL and model are required");
    if (
      !Number.isInteger(batchSize) ||
      batchSize < 1 ||
      !Number.isInteger(retries) ||
      retries < 0
    )
      throw new Error("Invalid embedding batchSize or retries");
    const result: number[][] = [];
    for (let offset = 0; offset < texts.length; offset += batchSize) {
      const input = texts.slice(offset, offset + batchSize);
      let data:
        | { data?: Array<{ index: number; embedding: number[] }> }
        | undefined;
      for (let attempt = 0; ; attempt++) {
        try {
          const response = await fetch(
            `${baseURL.replace(/\/+$/, "")}/embeddings`,
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
                ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
              },
              body: JSON.stringify({ model, input }),
              signal: options.signal,
            },
          );
          if (!response.ok) {
            if (response.status !== 429 && response.status < 500)
              throw Object.assign(
                new Error(
                  `Embedding request failed with status ${response.status}`,
                ),
                { permanent: true },
              );
            throw new Error(
              `Embedding request failed with status ${response.status}`,
            );
          }
          data = (await response.json()) as typeof data;
          break;
        } catch (error) {
          if (
            attempt >= retries ||
            options.signal?.aborted ||
            (error as { permanent?: boolean }).permanent
          )
            throw error;
          await new Promise((resolve) =>
            setTimeout(resolve, Math.min(100 * 2 ** attempt, 1000)),
          );
        }
      }
      const rows = data?.data;
      if (
        !Array.isArray(rows) ||
        rows.length !== input.length ||
        rows.some(
          (row, i) =>
            !row ||
            !Number.isInteger(row.index) ||
            row.index < 0 ||
            row.index >= input.length,
        ) ||
        new Set(rows.map((row) => row.index)).size !== input.length
      )
        throw new Error("Invalid embedding response");
      result.push(
        ...rows.sort((a, b) => a.index - b.index).map((row) => row.embedding),
      );
    }
    return result;
  }
}
