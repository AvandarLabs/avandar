import { Box } from "@mantine/core";
import { Render as PuckPageRender } from "@puckeditor/core";
import { DataPageFilterStateManager } from "@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager";
import type { getAvaPageMetadataFromDataPage } from "@/views/DataPagesApp/AvaPage/utils/getAvaPageMetadataFromDataPage/getAvaPageMetadataFromDataPage";
import type { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import type { useDataPagePuckConfig } from "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig";
import type { ReactNode, RefObject } from "react";

type Props = {
  avaPageMetadata: ReturnType<typeof getAvaPageMetadataFromDataPage>;
  puckConfig: ReturnType<typeof useDataPagePuckConfig>;
  puckData: ReturnType<typeof upgradeAvaPageData>;
  renderContainerRef: RefObject<HTMLDivElement | null>;
};

/**
 * Renders the data page off-screen so html2canvas has something to capture.
 *
 * Always mounted rather than rendered per step, because the capture reads the
 * live DOM node. It uses `<PuckPageRender>` directly instead of the Puck
 * editor frame so no editor chrome lands in the snapshot, and it is fixed at a
 * letter-page width so the captured layout matches the exported PDF.
 */
export function HiddenDataPageRender({
  avaPageMetadata,
  puckConfig,
  puckData,
  renderContainerRef,
}: Readonly<Props>): ReactNode {
  return (
    <Box
      ref={renderContainerRef}
      style={{
        position: "fixed",
        top: 0,
        left: "-10000px",
        width: 1100,
        background: "white",
        zIndex: -1,
      }}
      aria-hidden
    >
      <DataPageFilterStateManager.Provider>
        <PuckPageRender
          config={puckConfig}
          data={puckData}
          metadata={avaPageMetadata}
        />
      </DataPageFilterStateManager.Provider>
    </Box>
  );
}
