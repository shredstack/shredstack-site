"use client";

/**
 * Whether saving health answers is switched on (D-167). The pages read `FITNESS_HEALTH_SAVING` on the server
 * (`healthSavingEnabled(process.env)`) and pass the answer down; the default is off, so a page that doesn't provide it
 * never shows the health card or calls the health route. The API route checks the switch again on every request.
 */
import { createContext, useContext, type ReactNode } from "react";

const HealthSavingContext = createContext(false);

export function HealthSavingProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <HealthSavingContext.Provider value={enabled}>{children}</HealthSavingContext.Provider>;
}

export const useHealthSaving = () => useContext(HealthSavingContext);
