import type { ConfigService } from "../../../config/config.service";
import type { RagOptions } from "../rag.interface";
export function loadRagConfig(
  config: ConfigService,
): Required<Pick<RagOptions, "chunk" | "topK">> {
  const rag = (config.get("ai.rag") ?? {}) as RagOptions;
  const size = rag.chunk?.size ?? 1000;
  const overlap = rag.chunk?.overlap ?? 0;
  const topK = rag.topK ?? 4;
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    !Number.isInteger(overlap) ||
    overlap < 0 ||
    overlap >= size ||
    !Number.isInteger(topK) ||
    topK < 1
  )
    throw new Error("Invalid RAG chunk or topK configuration");
  return { chunk: { size, overlap }, topK };
}
