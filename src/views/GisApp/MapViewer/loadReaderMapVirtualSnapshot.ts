import { makeIdLookupMap, promiseReduce } from "@avandar/utils";
import { uuid } from "$/lib/uuid";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import {
  getDatasetIdsFromReaderMapConcepts,
  loadReaderMapConcepts,
} from "./readerMapDependencyHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { VirtualDatasetSnapshot } from "@/clients/qetl/QueryMediator/QueryMediator.types";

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

type SnapshotOptions = {
  userId: User.Id;
  workspaceId: Workspace.Id;
  rootIds: readonly Dataset.Id[];
  datasets: readonly Dataset.T[];
  conceptSources?: ReadonlyMap<Concept.Id, readonly Dataset.Id[]>;
};

/**
 * Returns the exact records useReaderMapGrant checks for a live reader map.
 * Missing or circular dependencies deny the map. A failed metadata request
 * rejects so the reader can retry the check.
 */
export async function loadReaderMapVirtualSnapshot({
  userId,
  workspaceId,
  rootIds,
  datasets,
  conceptSources,
}: Readonly<SnapshotOptions>): Promise<VirtualDatasetSnapshot | false> {
  const readable = makeIdLookupMap(datasets);
  const datasetsById = new Map<Dataset.Id, Dataset.T>();
  const definitionsById = new Map<Dataset.Id, VirtualDataset.T>();
  const visiting = new Set<Dataset.Id>();
  const checked = new Set<Dataset.Id>();
  let sources = conceptSources;

  const visit = async (ids: readonly Dataset.Id[]): Promise<boolean> => {
    const complete = ids.every((id) => {
      const dataset = readable.get(id);
      if (!dataset || visiting.has(id)) {
        return false;
      }
      datasetsById.set(id, dataset);
      return true;
    });
    if (!complete) {
      return false;
    }
    const pending = [...new Set(ids)].filter((id) => {
      return readable.get(id)?.sourceType === "virtual" && !checked.has(id);
    });
    const missing = pending.filter((id) => !definitionsById.has(id));
    if (missing.length > 0) {
      const rows = await VirtualDatasetClient.getAll({
        where: { workspace_id: { eq: workspaceId }, dataset_id: { in: missing } },
      });
      const matches = rows.filter((row) => {
        return row.workspaceId === workspaceId && missing.includes(row.datasetId);
      });
      matches.forEach((row) => {
        definitionsById.set(row.datasetId, row);
      });
      if (
        matches.length !== missing.length ||
        missing.some((id) => !definitionsById.has(id))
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
      const dependencies = _getDependencies(definitionsById.get(id)?.rawSql);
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

  if (!(await visit(rootIds))) {
    return false;
  }
  return {
    grantId: uuid(),
    revocation: new AbortController(),
    userId,
    workspaceId,
    datasetsById,
    definitionsById,
  };
}
