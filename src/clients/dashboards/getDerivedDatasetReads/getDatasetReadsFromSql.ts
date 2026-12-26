import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { hasColumn } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasetsHelpers";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";

/** Dataset source read extracted from a SQL query. */
export type DatasetSqlRead = {
  datasetId: Dataset.Id;
  columnNames: readonly string[] | "unknown";
};

/** Names dataset sources of a query for derived publication checks. */
export function getDatasetReadsFromSql({
  rawSql,
  conceptDatasetIds,
  availableColumnsByDatasetId,
}: Readonly<{
  rawSql: string;
  conceptDatasetIds: ReadonlyMap<Concept.Id, readonly Dataset.Id[]>;
  availableColumnsByDatasetId?: ReadonlyMap<Dataset.Id, readonly string[]>;
}>): DatasetSqlRead[] {
  const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(rawSql);
  if (analysis.kind !== "read" || analysis.internalTableNames.length > 0) {
    throw new Error("Cannot determine dataset query dependencies.");
  }
  const reads = getQueryReads(rawSql);
  const relation =
    analysis.relations.length === 1 ? analysis.relations[0] : undefined;
  const availableColumns =
    relation?.kind === "dataset"
      ? availableColumnsByDatasetId?.get(relation.id)
      : undefined;
  const columnNames =
    relation?.kind === "dataset" && reads.kind === "columns"
      ? [
          ...(reads.sourceColumns ?? reads.columns),
          ...(reads.sourcePreferredColumns ?? []).filter((columnName) => {
            return (
              availableColumns === undefined ||
              hasColumn({ columnNames: availableColumns, columnName })
            );
          }),
        ]
      : "unknown";
  return analysis.relations.flatMap((entry): DatasetSqlRead[] => {
    return entry.kind === "dataset"
      ? [{ datasetId: entry.id, columnNames }]
      : (conceptDatasetIds.get(entry.id) ?? []).map((datasetId) => {
          return {
            datasetId,
            columnNames: "unknown",
          };
        });
  });
}
