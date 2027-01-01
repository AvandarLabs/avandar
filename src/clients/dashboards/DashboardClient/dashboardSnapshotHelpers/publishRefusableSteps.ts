import { capturePublishAccess } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/capturePublishAccess";
import {
  loadPublishDatasetInputs,
  loadPublishMapInputs,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import { prepareMapSnapshots } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishDashboardParams } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { PublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

/**
 * Reads what the maps are compiled from and, for a limited publish, what the
 * charts are planned from. Its lists cover the whole workspace, so a 403 ends
 * access to every dataset in it.
 */
export async function loadPublishInputs(
  options: Readonly<{
    dashboard: Dashboard.T;
    hasLimits: boolean;
    visibility: PublishDashboardParams["visibility"];
  }>,
): Promise<
  PublishDatasetInputs & { access: ReturnType<typeof capturePublishAccess> }
> {
  const access = capturePublishAccess(options.dashboard.workspaceId);
  const inputs = await LocationReadScope.runRefusableRead({
    datasetIds: LocationReadScope.getWorkspaceDatasetIds(
      options.dashboard.workspaceId,
    ),
    read: () => {
      return options.hasLimits
        ? loadPublishDatasetInputs(options)
        : loadPublishMapInputs(options);
    },
  });
  return { ...inputs, access };
}

/**
 * Compiles the dashboard's maps. Each layer's query ends access to its own
 * datasets, so a refusal judged here can only end the session.
 */
export async function prepareRefusableMapSnapshots(
  options: Parameters<typeof prepareMapSnapshots>[0],
): Promise<MapSnapshot[]> {
  return await LocationReadScope.runRefusableRead({
    datasetIds: [],
    read: () => {
      return prepareMapSnapshots(options);
    },
  });
}
