import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { getReadColumns } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasetsHelpers";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";

export type DatasetSqlRead = { datasetId: Dataset.Id; columnNames: readonly string[] | "unknown" };

/** Names dataset sources of a query for derived publication checks. */
export function getDatasetReadsFromSql({ rawSql, conceptDatasetIds }: Readonly<{
  rawSql: string;
  conceptDatasetIds: ReadonlyMap<Concept.Id, readonly Dataset.Id[]>;
}>): DatasetSqlRead[] {
  const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(rawSql);
  if (analysis.kind !== "read" || analysis.internalTableNames.length > 0) {
    throw new Error("Cannot determine dataset query dependencies.");
  }
  const reads = getQueryReads(rawSql);
  const columnNames = analysis.relations.length === 1 && analysis.relations[0]?.kind === "dataset" && reads.kind === "columns" ? getReadColumns(reads) : "unknown";
  return analysis.relations.flatMap((relation): DatasetSqlRead[] => {
    return relation.kind === "dataset"
      ? [{ datasetId: relation.id, columnNames }]
      : (conceptDatasetIds.get(relation.id) ?? []).map((datasetId) => ({ datasetId, columnNames: "unknown" }));
  });
}
