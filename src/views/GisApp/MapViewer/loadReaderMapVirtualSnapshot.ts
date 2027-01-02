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

type SnapshotTraversal = {
  workspaceId: Workspace.Id;
  readable: ReadonlyMap<Dataset.Id, Dataset.T>;
  datasetsById: Map<Dataset.Id, Dataset.T>;
  definitionsById: Map<Dataset.Id, VirtualDataset.T>;
  visiting: Set<Dataset.Id>;
  checked: Set<Dataset.Id>;
  sources: SnapshotOptions["conceptSources"];
};

async function _loadMissingDefinitions({
  traversal,
  missing,
}: Readonly<{
  traversal: SnapshotTraversal;
  missing: Dataset.Id[];
}>): Promise<boolean> {
  const { workspaceId, definitionsById } = traversal;
  const rows = await VirtualDatasetClient.getAll({
    where: {
      workspace_id: { eq: workspaceId },
      dataset_id: { in: missing },
    },
  });
  const matches = rows.filter((row) => {
    return row.workspaceId === workspaceId && missing.includes(row.datasetId);
  });
  matches.forEach((row) => {
    definitionsById.set(row.datasetId, row);
  });
  return (
    matches.length === missing.length &&
    missing.every((id) => {
      return definitionsById.has(id);
    })
  );
}

async function _visitDatasetBranch({
  id,
  traversal,
}: Readonly<{
  id: Dataset.Id;
  traversal: SnapshotTraversal;
}>): Promise<boolean> {
  const { workspaceId, definitionsById, visiting, checked } = traversal;
  const dependencies = _getDependencies(definitionsById.get(id)?.rawSql);
  if (!dependencies) {
    return false;
  }
  const { datasetIds, conceptIds } = dependencies;
  if (conceptIds.length > 0) {
    traversal.sources ??= (await loadReaderMapConcepts(workspaceId)).sources;
    const mapped = getDatasetIdsFromReaderMapConcepts({
      conceptIds,
      sources: traversal.sources,
    });
    if (!mapped) {
      return false;
    }
    datasetIds.push(...mapped);
  }
  visiting.add(id);
  const granted = await _visitDatasets({ ids: datasetIds, traversal });
  visiting.delete(id);
  if (granted) {
    checked.add(id);
  }
  return granted;
}

async function _visitDatasets({
  ids,
  traversal,
}: Readonly<{
  ids: readonly Dataset.Id[];
  traversal: SnapshotTraversal;
}>): Promise<boolean> {
  const { readable, datasetsById, definitionsById, visiting, checked } =
    traversal;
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
  const missing = pending.filter((id) => {
    return !definitionsById.has(id);
  });
  if (
    missing.length > 0 &&
    !(await _loadMissingDefinitions({ traversal, missing }))
  ) {
    return false;
  }

  // Complete each branch before following a sibling that may reuse it.
  return promiseReduce<Dataset.Id, boolean>(
    pending,
    async (allowed, id) => {
      if (!allowed || checked.has(id)) {
        return allowed;
      }
      return await _visitDatasetBranch({ id, traversal });
    },
    true,
  );
}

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
  const traversal: SnapshotTraversal = {
    workspaceId,
    readable: makeIdLookupMap(datasets),
    datasetsById: new Map(),
    definitionsById: new Map(),
    visiting: new Set(),
    checked: new Set(),
    sources: conceptSources,
  };
  if (!(await _visitDatasets({ ids: rootIds, traversal }))) {
    return false;
  }
  return {
    grantId: uuid(),
    revocation: new AbortController(),
    userId,
    workspaceId,
    datasetsById: traversal.datasetsById,
    definitionsById: traversal.definitionsById,
  };
}
