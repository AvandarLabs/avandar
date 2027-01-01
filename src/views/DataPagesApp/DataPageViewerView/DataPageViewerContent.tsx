import { Box } from "@mantine/core";
import { Render as PuckPageRender } from "@puckeditor/core";
import { DataPageFilterStateManager } from "@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager";
import { DataPageAccessDeniedView } from "@/views/DataPagesApp/DataPageViewerView/DataPageAccessDeniedView/DataPageAccessDeniedView";
import { DataPageLoadErrorState } from "@/views/DataPagesApp/DataPageViewerView/DataPageLoadErrorState";
import { DataPageLoadingState } from "@/views/DataPagesApp/DataPageViewerView/DataPageLoadingState";
import { DataPagePreviewBanner } from "@/views/DataPagesApp/DataPageViewerView/DataPagePreviewBanner/DataPagePreviewBanner";
import { useHighlightTile } from "@/views/DataPageView/reader/useHighlightTile/useHighlightTile";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { getAvaPageMetadataFromDataPage } from "@/views/DataPagesApp/AvaPage/utils/getAvaPageMetadataFromDataPage/getAvaPageMetadataFromDataPage";
import type { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import type { useDataPagePuckConfig } from "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig";
import type { ReactNode } from "react";

type Props = {
  dataPage: DataPage.T;
  mode: "published" | "preview";
  workspaceSlug: string | undefined;
  canEdit: boolean;
  /** Puck id of a DataViz tile to scroll to and highlight once it renders. */
  highlightedTileId: string | undefined;
  isLoadingDatasets: boolean;
  loadingDatasetsError: Error | undefined;
  config: ReturnType<typeof useDataPagePuckConfig>;
  data: ReturnType<typeof upgradeAvaPageData>;
  metadata: ReturnType<typeof getAvaPageMetadataFromDataPage> | undefined;
};

/**
 * Picks between the four things a viewer route can show: access denied,
 * loading, load failure, or the rendered page.
 *
 * Absent `metadata` means the access decision failed, not that data is still
 * arriving, so it is checked before the loading state.
 */
export function DataPageViewerContent({
  dataPage,
  mode,
  workspaceSlug,
  canEdit,
  highlightedTileId,
  isLoadingDatasets,
  loadingDatasetsError,
  config,
  data,
  metadata,
}: Readonly<Props>): ReactNode {
  // Tiles mount only once the page renders, so the wait for the linked tile
  // starts then rather than while datasets are still loading.
  const isPageRendered =
    metadata !== undefined && !isLoadingDatasets && !loadingDatasetsError;
  useHighlightTile(isPageRendered ? highlightedTileId : undefined);
  if (!metadata) {
    return <DataPageAccessDeniedView />;
  }
  if (isLoadingDatasets) {
    return <DataPageLoadingState />;
  }
  if (loadingDatasetsError) {
    return <DataPageLoadErrorState />;
  }
  return (
    <DataPageFilterStateManager.Provider>
      <Box>
        {mode === "preview" && workspaceSlug ? (
          <DataPagePreviewBanner
            dataPage={dataPage}
            workspaceSlug={workspaceSlug}
            canEdit={canEdit}
          />
        ) : null}
        <PuckPageRender config={config} data={data} metadata={metadata} />
      </Box>
    </DataPageFilterStateManager.Provider>
  );
}
