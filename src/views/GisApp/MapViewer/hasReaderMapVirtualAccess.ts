import { makeIdLookupMap, promiseReduce } from "@avandar/utils";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import {
  getDatasetIdsFromReaderMapConcepts,
  loadReaderMapConcepts,
} from "./readerMapDependencyHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { Workspace } from "$/models/Workspace/Workspace";

function _getDependencies(
  rawSql: string | undefined,
): { datasetIds: Dataset.Id[]; conceptIds: Concept.Id[] } | undefined {
  if (!rawSql) {
    return undefined;
  }
  try {
    const analysis = DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(rawSql);
    if (analysis.kind !== "read" || analysis.internalTableNames.length > 0) {
      return undefined;
    }
    const datasetIds: Dataset.Id[] = [];
    const conceptIds: Concept.Id[] = [];
    analysis.relations.forEach((relation) => {
      if (relation.kind === "dataset") {
        datasetIds.push(relation.id);
      } else {
        conceptIds.push(relation.id);
      }
    });
    return { datasetIds, conceptIds };
  } catch {
    return undefined;
  }
}

/**
 * Checks the virtual sources of a live reader map for useReaderMapGrant.
 * Missing or circular dependencies deny the map. A failed metadata request
 * rejects so the reader can retry the check.
 */
export async function hasReaderMapVirtualAccess({
  workspaceId,
  virtualIds,
  datasets,
  conceptSources,
}: Readonly<{
  workspaceId: Workspace.Id;
  virtualIds: readonly Dataset.Id[];
  datasets: readonly Dataset.T[];
  conceptSources?: ReadonlyMap<Concept.Id, readonly Dataset.Id[]>;
}>): Promise<boolean> {
  const readable = makeIdLookupMap(datasets);
  const definitions = new Map<Dataset.Id, string>();
  const visiting = new Set<Dataset.Id>();
  const checked = new Set<Dataset.Id>();
  let sources = conceptSources;

  const visit = async (ids: readonly Dataset.Id[]): Promise<boolean> => {
    if (ids.some((id) => !readable.has(id) || visiting.has(id))) {
      return false;
    }
    const pending = [...new Set(ids)].filter((id) => {
      return readable.get(id)?.sourceType === "virtual" && !checked.has(id);
    });
    const missing = pending.filter((id) => !definitions.has(id));
    if (missing.length > 0) {
      const rows = await VirtualDatasetClient.getAll({
        where: { workspace_id: { eq: workspaceId }, dataset_id: { in: missing } },
      });
      const matches = rows.filter((row) => {
        return row.workspaceId === workspaceId && missing.includes(row.datasetId);
      });
      matches.forEach(({ datasetId, rawSql }) => {
        definitions.set(datasetId, rawSql);
      });
      if (
        matches.length !== missing.length ||
        missing.some((id) => !definitions.has(id))
      ) {
        return false;
      }
    }

    // A sibling may share a dependency. Only ancestors of this branch
    // indicate a cycle, so finish one branch before entering another.
    return promiseReduce<Dataset.Id, boolean>(pending, async (allowed, id) => {
      if (!allowed || checked.has(id)) {
        return allowed;
      }
      const dependencies = _getDependencies(definitions.get(id));
      if (!dependencies) {
        return false;
      }
      const { datasetIds, conceptIds } = dependencies;
      if (conceptIds.length > 0) {
        sources ??= (await loadReaderMapConcepts(workspaceId)).sources;
        const mapped = getDatasetIdsFromReaderMapConcepts({ conceptIds, sources });
        if (!mapped) {
          return false;
        }
        datasetIds.push(...mapped);
      }
      visiting.add(id);
      const granted = await visit(datasetIds);
      visiting.delete(id);
      if (granted) {
        checked.add(id);
      }
      return granted;
    }, true);
  };

  return visit(virtualIds);
}
