import { useLingui } from "@lingui/react/macro";
import { Drawer, Modal } from "@mantine/core";
import { MODAL_ABOVE_NUX_TOUR_Z_INDEX } from "@/config/Theme";
import { DataCatalogListingDetail } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView.module.css";
import type { DataCatalogViewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView.types";
import type { ReactNode } from "react";

type Props = {
  viewState: DataCatalogViewState;
};

/** Full-screen listing detail modal and responsive filters drawer. */
export function DataCatalogDetailOverlays({ viewState }: Props): ReactNode {
  const { t } = useLingui();
  return (
    <>
      <Modal
        opened={
          viewState.isDetailExpanded && viewState.selectedListing !== undefined
        }
        onClose={() => {
          viewState.setIsDetailExpanded(false);
        }}
        title={viewState.selectedListing?.displayName}
        size="calc(100vw - 4rem)"
        yOffset="2rem"
        // Above the Data Explorer's Open dataset modal, which hosts this
        // view too.
        zIndex={MODAL_ABOVE_NUX_TOUR_Z_INDEX}
        classNames={{
          content: css.dataCatalogViewExpandedContent,
          title: css.dataCatalogViewExpandedTitle,
          body: css.dataCatalogViewExpandedBody,
        }}
      >
        <DataCatalogListingDetail {...viewState.detailProps} isExpanded />
      </Modal>

      <Drawer
        opened={viewState.isFilterDrawerOpen}
        onClose={() => {
          viewState.setIsFilterDrawerOpen(false);
        }}
        title={t`Filters`}
        size="xs"
        // Above the Data Explorer's Open dataset modal, which hosts this
        // view too.
        zIndex={MODAL_ABOVE_NUX_TOUR_Z_INDEX}
        classNames={{
          content: css.dataCatalogViewDrawerContent,
          body: css.dataCatalogViewDrawerBody,
        }}
      >
        {viewState.filterRail}
      </Drawer>
    </>
  );
}
