import { useLingui } from "@lingui/react/macro";
import { Box } from "@mantine/core";
import { clsx } from "clsx";
import { DataCatalogDetailOverlays } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogDetailOverlays";
import { DataCatalogDetailPane } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogDetailPane";
import { DataCatalogEmptyState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogEmptyState";
import { DataCatalogResultsPane } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogResultsPane";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogView.module.css";
import { useDataCatalogView } from "./useDataCatalogView";
import type { DataCatalogViewProps } from "./DataCatalogView.types";

/**
 * Browse the public open-data catalog, narrow it, inspect a dataset, and add
 * it to the current workspace. Postgres searches, filters, sorts, and counts
 * the catalog, and the results load a page at a time as the list scrolls.
 *
 * Three panes fill whatever height the host gives the catalog: filters,
 * results, and the selected dataset. They are regions of one surface split
 * by hairlines, each scrolling on its own, so a catalog of thousands never
 * pushes the add action or the filters off screen. Where the catalog is too
 * narrow for three panes the filters fold into a drawer, and narrower still
 * the dataset replaces the results instead of sitting beside them.
 */
export function DataCatalogView(
  props: Readonly<DataCatalogViewProps>,
): JSX.Element {
  const viewState = useDataCatalogView(props);
  const { t } = useLingui();
  if (viewState.isCatalogEmpty) {
    return (
      <DataCatalogEmptyState
        boxProps={viewState.boxProps}
        action={viewState.requestDatasetButton}
      />
    );
  }

  return (
    <Box
      {...viewState.boxProps}
      className={clsx(css.dataCatalogView, viewState.className)}
    >
      <div
        className={clsx(
          css.dataCatalogViewBrowser,
          viewState.isSelectionShown && css.dataCatalogViewBrowserIsDetailOpen,
          viewState.hasNoMatches && css.dataCatalogViewBrowserHasNoMatches,
        )}
      >
        <aside className={css.dataCatalogViewRail} aria-label={t`Filters`}>
          {viewState.filterRail}
        </aside>
        <DataCatalogResultsPane viewState={viewState} />
        <DataCatalogDetailPane viewState={viewState} />
      </div>
      <DataCatalogDetailOverlays viewState={viewState} />
    </Box>
  );
}
