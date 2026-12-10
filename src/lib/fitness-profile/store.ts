/**
 * The Postgres side of the import handler (server only). Each method is one statement; the claim is a
 * single DELETE … RETURNING, so a link can be used once even under concurrent clicks (spec §3.6).
 *
 * The rate-limit read and the send insert are separate statements (neon-http has no interactive
 * transactions), so two simultaneous requests can both slip under a limit by one. The limits are a
 * guard against a misbehaving client, and the MCP's own limit (5/h per member) trips first.
 */
import { and, eq, gt, lte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { fitnessProfileImportSends, fitnessProfileImports } from "@/db/schema";
import type { ImportRow, ImportStore, RateWindow } from "./import-handler";

const toDate = (v: unknown): Date | null => (v === null || v === undefined ? null : new Date(v as string));

export const postgresImportStore: ImportStore = {
  async sweep(now, sendsBefore) {
    await db.delete(fitnessProfileImports).where(lte(fitnessProfileImports.expiresAt, now));
    await db.delete(fitnessProfileImportSends).where(lt(fitnessProfileImportSends.createdAt, sendsBefore));
  },

  async signatureSeen(signatureHash, since) {
    const rows = await db
      .select({ one: sql<number>`1` })
      .from(fitnessProfileImportSends)
      .where(and(eq(fitnessProfileImportSends.signatureHash, signatureHash), gt(fitnessProfileImportSends.createdAt, since)))
      .limit(1);
    return rows.length > 0;
  },

  async rateWindow(senderHash, since): Promise<RateWindow> {
    const s = fitnessProfileImportSends;
    const [row] = await db
      .select({
        senderCount: sql<string>`count(*) filter (where ${s.senderHash} = ${senderHash})`,
        senderOldest: sql<string | null>`min(${s.createdAt}) filter (where ${s.senderHash} = ${senderHash})`,
        globalCount: sql<string>`count(*)`,
        globalOldest: sql<string | null>`min(${s.createdAt})`,
      })
      .from(s)
      .where(and(eq(s.counted, true), gt(s.createdAt, since)));
    return {
      senderCount: Number(row?.senderCount ?? 0),
      senderOldest: toDate(row?.senderOldest),
      globalCount: Number(row?.globalCount ?? 0),
      globalOldest: toDate(row?.globalOldest),
    };
  },

  async recordSend(row) {
    const inserted = await db
      .insert(fitnessProfileImportSends)
      .values(row)
      .onConflictDoNothing({ target: fitnessProfileImportSends.signatureHash })
      .returning({ signatureHash: fitnessProfileImportSends.signatureHash });
    return inserted.length > 0;
  },

  async saveImport(row) {
    await db.insert(fitnessProfileImports).values(row);
  },

  async claimImport(tokenHash, now): Promise<ImportRow | null> {
    const rows = await db
      .delete(fitnessProfileImports)
      .where(and(eq(fitnessProfileImports.tokenHash, tokenHash), gt(fitnessProfileImports.expiresAt, now)))
      .returning();
    return rows[0] ?? null;
  },
};
