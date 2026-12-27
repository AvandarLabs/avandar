import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";

type VirtualDatasetSql = Pick<VirtualDataset.T, "datasetId" | "rawSql">;

/**
 * The datasets one SQL text names, or "unknown" when it could read any: it
 * names a concept, whose rows come from the datasets mapped to it, or it
 * cannot be analyzed.
 */
function _getNamedDatasetIds(rawSql: string): ReadonlySet<string> | "unknown" {
  const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(rawSql);
  if (analysis.kind !== "read") {
    return "unknown";
  }
  const datasetIds = analysis.relations.flatMap((relation) => {
    return relation.kind === "dataset" ? [relation.id] : [];
  });
  return datasetIds.length === analysis.relations.length
    ? new Set(datasetIds)
    : "unknown";
}

/**
 * The virtual datasets whose rows may hold rows of `datasetId`, through any
 * number of levels, without `datasetId` itself. A virtual dataset whose SQL
 * could read any dataset is always listed, so its rows are never kept by
 * mistake.
 */
export function getDatasetIdsBuiltFrom({
  datasetId,
  virtualDatasets,
}: Readonly<{
  datasetId: Dataset.Id;
  virtualDatasets: readonly VirtualDatasetSql[];
}>): Dataset.Id[] {
  const reads = virtualDatasets.map((virtualDataset) => {
    return {
      datasetId: virtualDataset.datasetId,
      namedIds: _getNamedDatasetIds(virtualDataset.rawSql),
    };
  });
  const affectedIds = new Set<Dataset.Id>([datasetId]);
  // Each pass adds one level at least, so the loop ends with the last one.
  for (let previousSize = 0; previousSize !== affectedIds.size;) {
    previousSize = affectedIds.size;
    reads.forEach(({ datasetId: readerId, namedIds }) => {
      const isAffected =
        namedIds === "unknown" ||
        [...affectedIds].some((affectedId) => {
          return namedIds.has(affectedId);
        });
      if (isAffected) {
        affectedIds.add(readerId);
      }
    });
  }
  affectedIds.delete(datasetId);
  return [...affectedIds];
}
