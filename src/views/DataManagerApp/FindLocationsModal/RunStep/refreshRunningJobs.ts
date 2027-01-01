import { runWithLimit } from "@/views/DataManagerApp/FindLocationsModal/RunStep/runWithLimit";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/**
 * Reads the person's running jobs again and reports whether that worked.
 * Never rejects. Use it after a start with an unknown outcome: only `true`
 * means a run that did start now shows its progress.
 */
export async function refreshRunningJobs(
  services: Pick<FindLocationsServices, "refreshRunningJobs">,
): Promise<boolean> {
  try {
    await runWithLimit((signal) => {
      return services.refreshRunningJobs({ signal });
    });
    return true;
  } catch {
    return false;
  }
}
