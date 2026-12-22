import { Inject, Injectable } from "@nestjs/common";
import { promises as fs } from "fs";
import path from "path";
import { createHash } from "crypto";
import { ConfigService } from "../../config/config.service";
import { EmbeddingGateway } from "../embedding/embedding.gateway";
import { VECTOR_STORE } from "../store/store.interface";
import type { VectorStore } from "../store/store.interface";
import type { RetrievalSource } from "./rag.interface";
import { loadRagConfig } from "./internal/load-rag-config";
import { chunk } from "./chunker";
@Injectable()
export class RetrieverService {
  constructor(
    private readonly config: ConfigService,
    private readonly embeddingsGateway: EmbeddingGateway,
    @Inject(VECTOR_STORE) private readonly store: VectorStore,
  ) {}
  async ingestFromDirectory(
    dir: string,
  ): Promise<{ ingested: number; chunks: number }> {
    const root = path.resolve(dir);
    const files: string[] = [];
    const visit = async (directory: string): Promise<void> => {
      const entries = await fs.readdir(directory, { withFileTypes: true });
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) await visit(file);
        else if (entry.isFile() && /\.(txt|md|markdown)$/i.test(entry.name))
          files.push(file);
      }
    };
    await visit(root);
    const options = loadRagConfig(this.config);
    const parts: Array<{
      id: string;
      source: string;
      content: string;
      metadata: Record<string, unknown>;
    }> = [];
    for (const file of files) {
      const source = path.relative(root, file).split(path.sep).join("/");
      const text = await fs.readFile(file, "utf8");
      chunk(text, options.chunk).forEach((content, index) =>
        parts.push({
          id: createHash("sha256")
            .update(root)
            .update("\0")
            .update(source)
            .update("\0")
            .update(String(index))
            .digest("hex"),
          source: file,
          content,
          metadata: { source, chunk: index },
        }),
      );
    }
    const vectors = await this.embeddingsGateway.embed(
      parts.map((part) => part.content),
    );
    await this.store.upsert(
      parts.map((part, index) => ({ ...part, vector: vectors[index] })),
      { replaceSources: files },
    );
    return { ingested: files.length, chunks: parts.length };
  }
  async retrieve(query: string, topK?: number): Promise<RetrievalSource[]> {
    if (typeof query !== "string" || !query.trim())
      throw new Error("A non-empty retrieval query is required");
    const limit = topK ?? loadRagConfig(this.config).topK;
    if (!Number.isInteger(limit) || limit < 1)
      throw new Error("topK must be a positive integer");
    const [vector] = await this.embeddingsGateway.embed([query]);
    return (await this.store.query(vector, limit)).map(
      ({ id, content, source, score, metadata }) => ({
        id,
        content,
        source,
        score,
        metadata,
      }),
    );
  }
}
