import { useQuery } from "@avandar/query-hooks";
import { loadPublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";

/** Options for loading chart-side derived dataset inputs. */
export type UsePublishChartInputsOptions = {
  dashboard: Dashboard.T;
  needsChartInputs: boolean;
  metadata: WorkspaceMapQueryMetadata | undefined;
  metadataVersion: number | undefined;
  isCheckingMetadata: boolean;
};

/** State returned by `usePublishChartInputs`. */
export type PublishChartInputsState = {
  needsChartInputs: boolean;
  chartInputs: PublishDatasetInputs | undefined;
  chartInputsQuery: { isError: boolean; refetch: () => Promise<unknown> };
  isCheckingChartInputs: boolean;
  chartInputsReady: boolean;
};

/**
 * Loads chart-side derived dataset inputs when custom publish limits are
 * active.
 */
export function usePublishChartInputs({
  dashboard,
  needsChartInputs,
  metadata,
  metadataVersion,
  isCheckingMetadata,
}: Readonly<UsePublishChartInputsOptions>): PublishChartInputsState {
  const [chartInputs, , chartInputsQuery] = useQuery({
    queryKey: ["publish-chart-inputs", dashboard, metadataVersion, metadata],
    queryFn: async () => {
      return LocationReadScope.runRefusableRead({
        datasetIds: LocationReadScope.getWorkspaceDatasetIds(
          dashboard.workspaceId,
        ),
        read: () => {
          return loadPublishDatasetInputs({
            dashboard,
            visibility: "workspace",
            metadata,
          });
        },
      });
    },
    enabled: needsChartInputs && metadata !== undefined,
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
  const isCheckingChartInputs =
    needsChartInputs &&
    (isCheckingMetadata || chartInputsQuery.fetchStatus !== "idle");
  const chartInputsReady =
    !needsChartInputs || (chartInputsQuery.isSuccess && !isCheckingChartInputs);
  return {
    needsChartInputs,
    chartInputs,
    chartInputsQuery,
    isCheckingChartInputs,
    chartInputsReady,
  };
}
