/**
 * The account routes' real wiring (server only): the magic-link session (only its user id goes on), the Postgres
 * store, the clock and the bundled library. The plumbing itself is pure and tested: account/route-core.ts.
 */
import { verifySession } from "@/lib/smart-cfd-auth";
import { bundledLibrary } from "./bundled-library";
import { postgresAccountStore } from "./account-store";
import { runAccountRoute, statusLimiter, writeLimiter, type AccountHandler, type AccountRuntime } from "./account/route-core";

const runtime = (limiter: AccountRuntime["limiter"]): AccountRuntime => ({
  session: async () => {
    const s = await verifySession();
    return s ? { userId: s.userId } : null;
  },
  deps: () => ({ store: postgresAccountStore, now: Date.now, lib: bundledLibrary() }),
  limiter,
  log: (line) => console.error(line),
});

export const runAccountWrite = (request: Request, where: string, handler: AccountHandler, body: boolean) => runAccountRoute(request, where, handler, runtime(writeLimiter), { body });
export const runAccountStatus = (request: Request, where: string, handler: AccountHandler) => runAccountRoute(request, where, handler, runtime(statusLimiter), { body: false });
