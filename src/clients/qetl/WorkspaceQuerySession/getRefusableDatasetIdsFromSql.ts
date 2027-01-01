import { propEq } from "@avandar/utils";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * The datasets a statement is about to read, whose location access ends when
 * the server answers a list or concept request made for it with HTTP 403.
 *
 * A concept's datasets are not known until its plan has been read, so a
 * statement that names a concept counts for every dataset of the workspace
 * that location access was granted to.
 */
export function getRefusableDatasetIdsFromSql(
  options: Readonly<{ rawSql: string; workspaceId: Workspace.Id }>,
): Dataset.Id[] {
  const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(
    options.rawSql,
  );
  if (analysis.kind === "mutating") {
    return analysis.readDatasetIds as Dataset.Id[];
  }
  if (analysis.kind === "unsafe") {
    return analysis.datasetIds as Dataset.Id[];
  }
  const namedDatasetIds = analysis.relations.flatMap((relation) => {
    return relation.kind === "dataset" ? [relation.id] : [];
  });
  const hasConcept = analysis.relations.some(propEq("kind", "concept"));
  return hasConcept
    ? [
        ...new Set([
          ...namedDatasetIds,
          ...LocationReadScope.getWorkspaceDatasetIds(options.workspaceId),
        ]),
      ]
    : namedDatasetIds;
}
