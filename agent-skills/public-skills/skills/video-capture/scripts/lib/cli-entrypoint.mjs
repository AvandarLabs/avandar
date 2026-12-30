import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Returns whether the module at `moduleUrl` is the script Node was started
 * with. `capture.mjs` and `build.mjs` check it before running, so a test can
 * import them without starting a recording.
 */
export function isCliEntrypoint(moduleUrl) {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return (
      realpathSync(process.argv[1]) === realpathSync(fileURLToPath(moduleUrl))
    );
  } catch {
    return false;
  }
}
