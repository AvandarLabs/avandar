import { useQuery } from "@avandar/query-hooks";
import { loadPublishWorkspaceMetadata } from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapReadHelpers";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";

let nextWorkspaceMetadataVersion = 0;

/** Workspace map query metadata paired with a monotonic version. */
export type VersionedWorkspaceMetadata = {
  metadata: WorkspaceMapQueryMetadata;
  version: number;
};

/** Loads shared workspace metadata for data page publication previews. */
export function usePublishWorkspaceMetadata({
  dataPage,
  targetVisibility,
  enabled,
}: Readonly<{
  dataPage: DataPage.T;
  targetVisibility: DataPage.Visibility;
  enabled: boolean;
}>): ReturnType<typeof useQuery<VersionedWorkspaceMetadata>> {
  return useQuery({
    queryKey: ["publish-workspace-metadata", dataPage, targetVisibility],
    queryFn: async () => {
      const metadata = await loadPublishWorkspaceMetadata(
        dataPage.workspaceId,
      );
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
