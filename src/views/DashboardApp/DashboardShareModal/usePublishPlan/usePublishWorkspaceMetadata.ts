import { useQuery } from "@avandar/query-hooks";
import { loadPublishWorkspaceMetadata } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReadHelpers";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";

let nextWorkspaceMetadataVersion = 0;

/** Workspace map query metadata paired with a monotonic version. */
export type VersionedWorkspaceMetadata = {
  metadata: WorkspaceMapQueryMetadata;
  version: number;
};

/** Loads shared workspace metadata for dashboard publication previews. */
export function usePublishWorkspaceMetadata({
  dashboard,
  targetVisibility,
  enabled,
}: Readonly<{
  dashboard: Dashboard.T;
  targetVisibility: Dashboard.Visibility;
  enabled: boolean;
}>): ReturnType<typeof useQuery<VersionedWorkspaceMetadata>> {
  return useQuery({
    queryKey: ["publish-workspace-metadata", dashboard, targetVisibility],
    queryFn: async () => {
      const { workspaceId } = dashboard;
      const metadata = await LocationReadScope.runRefusableRead({
        datasetIds: LocationReadScope.getWorkspaceDatasetIds(workspaceId),
        read: () => {
          return loadPublishWorkspaceMetadata(workspaceId);
        },
      });
      nextWorkspaceMetadataVersion += 1;
      return { metadata, version: nextWorkspaceMetadataVersion };
    },
    enabled,
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
}
