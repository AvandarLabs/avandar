import { useLingui } from "@lingui/react/macro";
import { Group, Loader } from "@mantine/core";
import { DataCatalogListingDetail } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView.module.css";
import type { DataCatalogViewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView.types";
import type { ReactNode } from "react";

type Props = {
  viewState: DataCatalogViewState;
};

/** Right pane showing the selected dataset's detail or loading spinner. */
export function DataCatalogDetailPane({ viewState }: Props): ReactNode {
  const { t } = useLingui();
  if (viewState.hasNoMatches) {
    return null;
  }

  return (
    <section
      className={css.dataCatalogViewDetail}
      aria-label={t`Dataset details`}
    >
      {viewState.isSelectionShown && viewState.isLoadingSelectedListing ? (
        <Group justify="center" py="xl">
          <Loader size="sm" aria-label={t`Loading dataset`} />
        </Group>
      ) : (
        <DataCatalogListingDetail
          {...viewState.detailProps}
          onExpand={() => {
            viewState.setIsDetailExpanded(true);
          }}
        />
      )}
    </section>
  );
}
