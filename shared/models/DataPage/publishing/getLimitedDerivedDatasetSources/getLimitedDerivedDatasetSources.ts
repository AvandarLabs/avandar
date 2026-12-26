import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier.ts";
import type { PublishDerivedDataset } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types.ts";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/**
 * Lists limited sources that need a publication choice on a derived dataset.
 * Used by planning and preview rows independently of that dataset's mode.
 */
export function getLimitedDerivedDatasetSources({
  derivedDataset,
  settings,
}: Readonly<{
  derivedDataset: PublishDerivedDataset;
  settings: PublishSettings.T;
}>): Array<{ datasetId: Dataset.Id; datasetName: string }> {
  const limited = new Map<
    Dataset.Id,
    { datasetId: Dataset.Id; datasetName: string }
  >();
  derivedDataset.sourceReads.forEach((read) => {
    const slice = settings.slices[read.datasetId];
    if (slice?.mode !== "custom") {
      return;
    }
    const selected = new Set(slice.columns.map(foldSqlIdentifier));
    if (
      slice.rowFilters.length > 0 ||
      read.availableColumns === undefined ||
      read.columnNames === "unknown" ||
      read.columnNames.some((name) => {
        return !selected.has(foldSqlIdentifier(name));
      })
    ) {
      limited.set(read.datasetId, {
        datasetId: read.datasetId,
        datasetName: read.datasetName,
      });
    }
  });
  return [...limited.values()];
}
