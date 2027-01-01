import { prepareMapSnapshots } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import type { PrepareMapSnapshotsOptions } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

/**
 * Compiles a publish's maps, then repeats the checks on the location settings
 * they read, so a change during compilation stops the publish. Returns the
 * checks too, for the caller to run again before uploading.
 */
export async function prepareMapSnapshotsWithSourceAssertions(
  options: Readonly<Omit<PrepareMapSnapshotsOptions, "onLocationSourcesRead">>,
): Promise<{
  mapSnapshots: MapSnapshot[];
  mapSourceAssertions: Array<() => void>;
}> {
  const mapSourceAssertions: Array<() => void> = [];
  const mapSnapshots = await prepareMapSnapshots({
    ...options,
    onLocationSourcesRead: (assertSourcesCurrent) => {
      mapSourceAssertions.push(assertSourcesCurrent);
    },
  });
  mapSourceAssertions.forEach((assertSourcesCurrent) => {
    assertSourcesCurrent();
  });
  return { mapSnapshots, mapSourceAssertions };
}
