import { handleImport } from "@/lib/fitness-profile/import-handler";
import { logError, readCapped, toResponse } from "@/lib/fitness-profile/http";
import { SENDER_HEADER, SIGNATURE_HEADER, TIMESTAMP_HEADER } from "@/lib/fitness-profile/signing";
import { postgresImportStore } from "@/lib/fitness-profile/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/fitness-profile/imports: server-to-server import from the ShredStack PushPress MCP.
 * Contract: claude_instructions/how_fit_are_you_tool/import-endpoint-contract.md. All logic is in
 * src/lib/fitness-profile/import-handler.ts; this only adapts the request.
 */
export async function POST(request: Request) {
  const h = request.headers;
  const result = await handleImport(
    {
      contentType: h.get("content-type"),
      contentLength: h.get("content-length"),
      headers: { timestamp: h.get(TIMESTAMP_HEADER), sender: h.get(SENDER_HEADER), signature: h.get(SIGNATURE_HEADER) },
      readBody: (cap) => readCapped(request.body, cap),
      origin: new URL(request.url).origin,
    },
    {
      now: Date.now,
      secrets: { current: process.env.FITNESS_PROFILE_IMPORT_SECRET, previous: process.env.FITNESS_PROFILE_IMPORT_SECRET_PREVIOUS },
      store: postgresImportStore,
      onError: logError("fitness-profile import"),
    }
  );
  return toResponse(result);
}
