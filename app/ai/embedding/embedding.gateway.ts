import { Injectable } from "@nestjs/common";
import { ConfigService } from "../../config/config.service";
import { loadEmbeddingConfig } from "./internal/load-embedding-config";
import type { EmbeddingOptions } from "./embedding.interface";
@Injectable()
export class EmbeddingGateway {
  constructor(private readonly config: ConfigService) {}
  async embed(
    texts: string[],
    options: EmbeddingOptions = {},
  ): Promise<number[][]> {
    if (!Array.isArray(texts) || texts.some((text) => typeof text !== "string"))
      throw new Error("Embedding input must be an array of strings");
    if (!texts.length) return [];
    const vectors = await loadEmbeddingConfig(this.config, options.model).embed(
      texts,
      options,
    );
    if (
      !Array.isArray(vectors) ||
      vectors.length !== texts.length ||
      vectors.some(
        (vector) =>
          !Array.isArray(vector) ||
          !vector.length ||
          vector.some(
            (value) => typeof value !== "number" || !Number.isFinite(value),
          ),
      ) ||
      vectors.some((vector) => vector.length !== vectors[0].length)
    )
      throw new Error("Invalid embedding vectors");
    return vectors;
  }
}
