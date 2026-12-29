import { getIsOnline } from "@avandar/browser-utils";
import { where } from "@avandar/utils";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";

/** The definition kind a virtual dataset's cached rows are keyed by. */
const VIRTUAL_SQL_DEFINITION_KIND = "virtual_sql";

/**
 * A virtual dataset's defining SQL as the definition its cached rows are
 * stored and probed under, so an edited definition is a miss.
 */
export function makeVirtualRelationDefinition(
  rawSql: string,
): LogicalDefinition {
  return { kind: VIRTUAL_SQL_DEFINITION_KIND, text: rawSql };
}

function _rememberVirtualRecord({
  datasetIds,
  recordsByDatasetId,
  data,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  recordsByDatasetId: Map<Dataset.Id, VirtualDataset.T>;
  data: unknown;
}>): void {
  const records = Array.isArray(data) ? data : [data];
  records.forEach((record: unknown) => {
    if (
      record === null ||
      typeof record !== "object" ||
      !("datasetId" in record) ||
      !("rawSql" in record) ||
      typeof record.rawSql !== "string"
    ) {
      return;
    }
    const datasetId = record.datasetId as Dataset.Id;
    if (datasetIds.includes(datasetId) && !recordsByDatasetId.has(datasetId)) {
      recordsByDatasetId.set(datasetId, record as VirtualDataset.T);
    }
  });
}

function _getCachedVirtualDefinitions(
  datasetIds: readonly Dataset.Id[],
): Record<string, LogicalDefinition> {
  const recordsByDatasetId = new Map<Dataset.Id, VirtualDataset.T>();
  if (VirtualDatasetClient.QueryKeys?.getAll) {
    datasetIds.forEach((id) => {
      _rememberVirtualRecord({
        datasetIds,
        recordsByDatasetId,
        data: AvaQueryClient.getQueryData(
          VirtualDatasetClient.QueryKeys.getAll(
            where("dataset_id", "in", [id]),
          ),
        ),
      });
    });
  }
  if (VirtualDatasetClient.getClientName) {
    AvaQueryClient.getQueryCache()
      .findAll({ queryKey: [VirtualDatasetClient.getClientName()] })
      .forEach((query) => {
        _rememberVirtualRecord({
          datasetIds,
          recordsByDatasetId,
          data: query.state.data,
        });
      });
  }
  return Object.fromEntries(
    [...recordsByDatasetId].map(([id, record]) => {
      return [id, makeVirtualRelationDefinition(record.rawSql)];
    }),
  );
}

/**
 * Reads virtual SQL definitions for the query runner's storage probes.
 * Offline reads and failed batch reads assemble definitions from cached
 * records.
 */
export async function getVirtualRelationDefinitions(
  datasetIds: readonly Dataset.Id[],
): Promise<Record<string, LogicalDefinition>> {
  if (datasetIds.length === 0) {
    return {};
  }
  const filters = where("dataset_id", "in", datasetIds);
  if (
    getIsOnline() === false &&
    VirtualDatasetClient.QueryKeys?.getAll &&
    AvaQueryClient.getQueryData(
      VirtualDatasetClient.QueryKeys.getAll(filters),
    ) === undefined
  ) {
    return _getCachedVirtualDefinitions(datasetIds);
  }
  try {
    const sources = await VirtualDatasetClient.withCache(AvaQueryClient)
      .withEnsureQueryData()
      .getAll(filters);
    return Object.fromEntries(
      sources.map((source) => {
        return [source.datasetId, makeVirtualRelationDefinition(source.rawSql)];
      }),
    );
  } catch (error) {
    Logger.error(
      "Could not read virtual dataset definitions; the query runs without them",
      { error },
    );
    return _getCachedVirtualDefinitions(datasetIds);
  }
}
