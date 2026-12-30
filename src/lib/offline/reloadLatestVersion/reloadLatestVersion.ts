import { isAppReachable } from "@/lib/offline/AppUpdateWait/isAppReachable";
import { waitForCleanup } from "@/lib/offline/AppUpdateWait/waitForCleanup";

/**
 * Reloads with the newest app for pages this version cannot open or edit.
 * Without a connection the saved app stays available for offline use.
 */
export async function reloadLatestVersion(): Promise<
  "reloading" | "no_connection"
> {
  if (!(await isAppReachable())) {
    return "no_connection";
  }
  // Cleanup can stall. A manual reload may proceed if the server still answers.
  if (!(await waitForCleanup()) && !(await isAppReachable())) {
    return "no_connection";
  }
  window.location.reload();
  return "reloading";
}
