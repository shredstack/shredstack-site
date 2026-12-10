/** Request/Response adapters for the fitness-profile routes (server only). Handlers stay pure. */
import type { HandlerResult } from "./import-handler";

/** Read a body stream with a hard cap: null as soon as more than `cap` bytes arrive (the stream is cancelled). */
export async function readCapped(stream: ReadableStream<Uint8Array> | null, cap: number): Promise<Uint8Array | null> {
  if (!stream) return new Uint8Array(0);
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export const NO_STORE = { "Cache-Control": "no-store" } as const;

export function toResponse(result: HandlerResult): Response {
  return Response.json(result.body, { status: result.status, headers: { ...NO_STORE, ...(result.headers ?? {}) } });
}

/** Log an unexpected error without request bodies or profile contents. */
export function logError(where: string) {
  return (error: unknown) => console.error(`${where}:`, error instanceof Error ? `${error.name}: ${error.message}` : "unknown error");
}
