import { useMemo } from "react";
import { GlobalAppConfig } from "$/config/GlobalAppConfig";
import { DatasetPreviewSection } from "@/components/DatasetPreviewSection/DatasetPreviewSection";
import type { CatalogListingPreviewState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useCatalogListingPreview/useCatalogListingPreview";
import type { ReactNode } from "react";

/**
 * The preview grid's height in the narrow pane: tall enough for a dozen rows
 * without burying the facts below it. Full screen gives it the default.
 */
const PANE_PREVIEW_GRID_HEIGHT = 360;

type Props = {
  preview: CatalogListingPreviewState;
  isExpanded: boolean;
};

/**
 * The date columns the preview grid should format. A list becomes the set
 * the grid queries. Anything else, including a preview restored from a cache
 * that stored a Set as JSON, counts as no date columns, so the grid still
 * renders.
 */
function _dateColumnNamesForGrid(
  dateColumnNames: readonly string[] | undefined,
): ReadonlySet<string> | undefined {
  if (!Array.isArray(dateColumnNames)) {
    return undefined;
  }
  return new Set(dateColumnNames);
}

/** Preview grid for a catalog listing's first rows when available. */
export function DataCatalogListingDetailPreview({
  preview,
  isExpanded,
}: Props): ReactNode {
  const dateColumnNames = useMemo(() => {
    return _dateColumnNamesForGrid(preview.preview?.dateColumnNames);
  }, [preview.preview?.dateColumnNames]);

  if (!preview.isAvailable) {
    return null;
  }

  return (
    <DatasetPreviewSection
      columnNames={preview.preview?.columnNames ?? []}
      rows={preview.preview?.rows}
      maxPreviewRows={GlobalAppConfig.dataManagerApp.maxPreviewRows}
      dateColumnNames={dateColumnNames}
      isLoading={preview.isLoading}
      isError={preview.isError}
      gridHeight={isExpanded ? undefined : PANE_PREVIEW_GRID_HEIGHT}
    />
  );
}
