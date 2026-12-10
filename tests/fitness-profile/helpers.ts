/** Shared test doubles for the fitness-profile import: an in-memory store, a fake clock, a signed request. */
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import type { ImportRequest, ImportRow, ImportStore, RateWindow } from "@/lib/fitness-profile/import-handler";
import { sign } from "@/lib/fitness-profile/signing";

export const SECRET = "test-secret-0123456789abcdef0123456789abcdef";
export const OLD_SECRET = "previous-secret-fedcba9876543210fedcba98765";
export const SENDER = "snd_TestSenderPseudonym01";
export const ORIGIN = "https://www.shredstack.net";
/** 2026-12-11T18:00:00Z */
export const T0 = 1797012000 * 1000;

export class FakeClock {
  constructor(public ms = T0) {}
  now = () => this.ms;
  advance(seconds: number) {
    this.ms += seconds * 1000;
  }
}

interface SendRow {
  signatureHash: string;
  senderHash: string;
  createdAt: Date;
  counted: boolean;
}

/** Same semantics as the Postgres store (store.ts), in memory. */
export class MemoryStore implements ImportStore {
  sends: SendRow[] = [];
  imports = new Map<string, ImportRow>();
  sweeps = 0;

  async sweep(now: Date, sendsBefore: Date) {
    this.sweeps++;
    for (const [k, v] of this.imports) if (v.expiresAt <= now) this.imports.delete(k);
    this.sends = this.sends.filter((s) => s.createdAt >= sendsBefore);
  }
  async signatureSeen(signatureHash: string, since: Date) {
    return this.sends.some((s) => s.signatureHash === signatureHash && s.createdAt > since);
  }
  async rateWindow(senderHash: string, since: Date): Promise<RateWindow> {
    const counted = this.sends.filter((s) => s.counted && s.createdAt > since);
    const mine = counted.filter((s) => s.senderHash === senderHash);
    const oldest = (rows: SendRow[]) => (rows.length ? new Date(Math.min(...rows.map((r) => r.createdAt.getTime()))) : null);
    return { senderCount: mine.length, senderOldest: oldest(mine), globalCount: counted.length, globalOldest: oldest(counted) };
  }
  async recordSend(row: SendRow) {
    if (this.sends.some((s) => s.signatureHash === row.signatureHash)) return false;
    this.sends.push(row);
    return true;
  }
  async saveImport(row: ImportRow) {
    this.imports.set(row.tokenHash, row);
  }
  async claimImport(tokenHash: string, now: Date) {
    const row = this.imports.get(tokenHash);
    if (!row || row.expiresAt <= now) return null;
    this.imports.delete(tokenHash);
    return row;
  }
}

/** A small valid profile (synthetic). */
export function sampleProfile(overrides: Partial<FitnessProfile> = {}): FitnessProfile {
  return {
    schema: "shredstack.fitness-profile",
    schema_version: "1.0",
    generated_at: "2026-12-11T17:59:00Z",
    generator: { name: "shredstack-pushpress-mcp", version: "0.0.0-test", library_version: "2026.12" },
    window: { start: "2025-12-11", end: "2026-12-11", extended_movements: [] },
    athlete: { sex: "female", age_group: null, bodyweight: null, units: "lb", gym_rx_profile: {} },
    lifts: [{ lift: "back-squat", reps: 1, load: 150, date: "2026-10-01", source: "lift_record", made: true }],
    benchmarks: [],
    movements: [],
    other_movements: [],
    open_history: [],
    gym_modifications: [],
    test_week: [],
    data_quality: { scores_total: 10, scores_missing_description: 0, movements_insufficient: [], warnings: [] },
    consent: { share_with_shredstack: true, contribute_to_community: false },
    ...overrides,
  };
}

export interface RequestOptions {
  body?: string | Uint8Array;
  secret?: string;
  timestampSeconds?: number;
  sender?: string;
  signature?: string | null;
  contentType?: string | null;
  contentLength?: string | null;
  /** Pretend the stream had this many more bytes than `body` (for the capped read). */
  streamedBytes?: number;
}

/** A signed ImportRequest the pure handler accepts. Defaults: sampleProfile, now = T0. */
export function signedRequest(clock: FakeClock, o: RequestOptions = {}): ImportRequest {
  const body = o.body ?? JSON.stringify(sampleProfile());
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
  const ts = String(o.timestampSeconds ?? Math.floor(clock.now() / 1000));
  const sender = o.sender ?? SENDER;
  const signature = o.signature === undefined ? sign(o.secret ?? SECRET, ts, sender, bytes) : o.signature;
  const size = o.streamedBytes ?? bytes.byteLength;
  return {
    contentType: o.contentType === undefined ? "application/json" : o.contentType,
    contentLength: o.contentLength === undefined ? String(bytes.byteLength) : o.contentLength,
    headers: { timestamp: ts, sender, signature },
    readBody: async (cap) => (size > cap ? null : bytes),
    origin: ORIGIN,
  };
}
