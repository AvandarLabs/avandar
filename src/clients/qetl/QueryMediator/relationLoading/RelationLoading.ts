import { unionColumnSets } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { createRegistryForFetch } from "@/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch";
import { makeVirtualRelationDefinition } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { loadRelationBytes } from "@/clients/qetl/QueryMediator/relationLoading/loadRelationBytes";
import { probeStorageRelationCache } from "@/clients/qetl/QueryMediator/relationLoading/storageRelationCacheOps";
import { getWrapperForRef } from "@/clients/qetl/RelationRegistry/RelationRegistry";
import { Logger } from "@/utils/Logger";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  AcquiredRelationBytes,
  NeededColumnsByDatasetId,
  QetlRunQuery,
  RelationFetchedListener,
  RelationSource,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { RelationRegistry } from "@/clients/qetl/RelationRegistry/RelationRegistry";
import type { ILogger } from "@avandar/logger";

type FetchRelationSourceOptions = {
  relationSource: RelationSource;
  datasetDuckDbLease: DatasetDuckDbLease;
  runQuery: QetlRunQuery;
  relationRegistry: RelationRegistry;
  neededByDatasetId: NeededColumnsByDatasetId;
  growFromColumnsByDatasetId: NeededColumnsByDatasetId;
};

/** Input to {@link RelationLoading.fetchRelationBytes}. */
type FetchRelationBytesOptions = {
  datasetDuckDbLease: DatasetDuckDbLease;
  growFromColumnsByDatasetId: NeededColumnsByDatasetId;
  neededByDatasetId: NeededColumnsByDatasetId;
  relationSources: readonly RelationSource[];
  runQuery: QetlRunQuery;
  /** Awaited with each source's bytes before the next source is read. */
  onRelationAcquired?: (relation: AcquiredRelationBytes) => Promise<void>;
  /** Called after each source's bytes arrive, in fetch order. */
  onRelationFetched?: RelationFetchedListener;
};

/** Named so wrapper diagnostics are attributable to relation acquisition. */
const _relationLogger: ILogger = Logger.appendName("QetlRelations");

async function _projectAcquiredBlob(
  options: Readonly<{
    columns: readonly string[] | "all";
    datasetDuckDbLease: DatasetDuckDbLease;
    parquetBlob: Blob;
  }>,
): Promise<Blob> {
  if (options.columns === "all") {
    return options.parquetBlob;
  }
  return DuckDbClient.projectParquetBlob({
    columns: options.columns,
    datasetDuckDbLease: options.datasetDuckDbLease,
    parquetBlob: options.parquetBlob,
  });
}

/** The definition a relation source's rows are produced from, if it has one. */
function _getRelationDefinition(
  relationSource: Readonly<RelationSource>,
): LogicalDefinition | undefined {
  return relationSource.sourceType === "virtual"
    ? makeVirtualRelationDefinition(relationSource.sourceDataset.rawSql)
    : undefined;
}

/** Fetches one relation's bytes through the wrapper the registry resolves. */
async function _fetchRelationSource(
  options: Readonly<FetchRelationSourceOptions>,
): Promise<AcquiredRelationBytes> {
  const { dataset } = options.relationSource;
  const ref = { kind: "dataset", id: dataset.id } as const;
  const wrapper = getWrapperForRef(options.relationRegistry, ref);

  if (!wrapper?.acquire) {
    throw new Error(
      `No wrapper can acquire dataset '${dataset.id}' (${dataset.name})`,
    );
  }

  const acquireSet = unionColumnSets(
    options.neededByDatasetId[dataset.id] ?? "all",
    options.growFromColumnsByDatasetId[dataset.id] ?? [],
  );
  const acquired = await wrapper.acquire(
    { ref, columns: acquireSet },
    { workspaceId: dataset.workspaceId, logger: _relationLogger },
  );
  return {
    columns: acquireSet,
    datasetId: dataset.id,
    definition: _getRelationDefinition(options.relationSource),
    parquetBlob: await _projectAcquiredBlob({
      columns: acquireSet,
      datasetDuckDbLease: options.datasetDuckDbLease,
      parquetBlob: acquired.parquetBlob,
    }),
    staleAt:
      acquired.maxAgeMs === undefined
        ? undefined
        : Date.now() + acquired.maxAgeMs,
  };
}

/**
 * Fetches each relation's parquet bytes, one relation source at a time, and
 * reports each dataset as its bytes arrive. Sequential so nested virtual
 * dataset queries never race on the shared queryable relation cache.
 */
async function _fetchRelationBytes(
  options: Readonly<FetchRelationBytesOptions>,
): Promise<AcquiredRelationBytes[]> {
  const relationRegistry = createRegistryForFetch(options);

  return options.relationSources.reduce<Promise<AcquiredRelationBytes[]>>(
    async (priorBytesPromise, relationSource) => {
      // Chaining on the prior promise keeps fetches sequential.
      // react-doctor-disable-next-line
      const priorBytes = await priorBytesPromise;
      // react-doctor-disable-next-line
      const relationBytes = await _fetchRelationSource({
        ...options,
        relationSource,
        relationRegistry,
      });
      notifyRelationFetched(
        options.onRelationFetched,
        relationSource.dataset.id,
      );
      // react-doctor-disable-next-line
      await options.onRelationAcquired?.(relationBytes);
      return priorBytes.concat(relationBytes);
    },
    Promise.resolve([]),
  );
}

/** Probes the storage cache, fetches misses, then loads bytes for a query. */
export const RelationLoading = {
  /** Probe storage relation cache exposed by `RelationLoading`. */
  probeStorageRelationCache,
  /** Fetches relation bytes. */
  fetchRelationBytes: _fetchRelationBytes,
  /** Loads relation bytes into DuckDB with verified physical coverage. */
  loadRelationBytes,
};
