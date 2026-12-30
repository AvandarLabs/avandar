import { useQuery } from "@avandar/query-hooks";
import { loadPublishDatasetInputs } from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapReadHelpers";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { PublishDatasetInputs } from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapReadHelpers";
import type { WorkspaceMapQueryMetadata } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";

/** Options for loading chart-side derived dataset inputs. */
export type UsePublishChartInputsOptions = {
  dataPage: DataPage.T;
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
  dataPage,
  needsChartInputs,
  metadata,
  metadataVersion,
  isCheckingMetadata,
}: Readonly<UsePublishChartInputsOptions>): PublishChartInputsState {
  const [chartInputs, , chartInputsQuery] = useQuery({
    queryKey: ["publish-chart-inputs", dataPage, metadataVersion, metadata],
    queryFn: async () => {
      return loadPublishDatasetInputs({
        dataPage,
        visibility: "workspace",
        metadata,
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
