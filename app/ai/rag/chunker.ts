import type { RagChunkOptions } from "./rag.interface";
export function chunk(text: string, options: RagChunkOptions): string[] {
  const { size, overlap = 0 } = options;
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    !Number.isInteger(overlap) ||
    overlap < 0 ||
    overlap >= size
  )
    throw new Error("Invalid chunk size or overlap");
  const chunks: string[] = [];
  for (let start = 0; start < text.length; start += size - overlap) {
    chunks.push(text.slice(start, start + size));
    if (start + size >= text.length) break;
  }
  return chunks;
}
