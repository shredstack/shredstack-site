/**
 * The health route's real wiring (server only): the Postgres store, the clock and the server switch, read at request
 * time. The plumbing itself is pure and tested: health/route-core.ts.
 */
import { healthSavingEnabled } from "./health/config";
import { postgresHealthStore } from "./health-store";
import { healthLimiter, runHealthRoute, type HealthHandler } from "./health/route-core";

export const runHealth = (request: Request, where: string, handler: HealthHandler, body: boolean) =>
  runHealthRoute(
    request,
    where,
    handler,
    { deps: () => ({ store: postgresHealthStore, now: Date.now, enabled: healthSavingEnabled(process.env) }), limiter: healthLimiter, log: (line) => console.error(line) },
    { body }
  );
