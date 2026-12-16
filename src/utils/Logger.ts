import { createWebLogger } from "@avandar/logger";

/** Logger available to utils callers. */
export const Logger = createWebLogger({
  // do not show console.logs in production
  suppressConsoleLog: !import.meta.env.DEV,
});
