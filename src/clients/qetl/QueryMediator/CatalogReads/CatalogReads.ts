import { getIsOnline } from "@avandar/browser-utils";
import { where } from "@avandar/utils";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { isSnapshotProofFreshByTime } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import {
  executeBindingRead,
  executeFoundLocationsRead,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsExecutors";
import {
  buildFoundLocationsQuery,
  buildGeocodingBindingQuery,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsQueryBuilders";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import {
  EMPTY_FOUND_LOCATIONS,
  getGeocodingBindingRevision,
  LocationSnapshots,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type {
  CatalogQuery,
  CatalogReadsTestDependencies,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  Query,
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from "@tanstack/react-query";

export type {
  CatalogQuery,
  CatalogReadsTestDependencies,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";

type TicketReadOptions<Data> = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  kind: "binding" | "found";
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision: string | null;
  executeFetch: (context: QueryFunctionContext) => Promise<Data>;
}>;

let testDependencies: CatalogReadsTestDependencies = {};

function _getQueryClient(): QueryClient {
  return testDependencies.queryClient ?? getScopeDependencies().queryClient;
}

function _getExecutorDependencies() {
  return {
    isOnline: testDependencies.isOnline ?? getIsOnline,
    readBindingByDatasetId:
      testDependencies.getGeocodingBindingByDatasetId ??
      ((params: Readonly<{ datasetId: Dataset.Id }>) => {
        return DatasetGeocodingBindingClient.getByDatasetId(params);
      }),
    readFoundLocationsByDatasetId:
      testDependencies.getFoundLocationsByDatasetId ??
      ((params: Readonly<{ datasetId: Dataset.Id }>) => {
        return GeocodedAddressClient.getAllByDatasetId(params);
      }),
  };
}

function _getAuthDependencies() {
  return {
    waitForPlatform: testDependencies.waitForPlatform ?? waitForPlatform,
    getDatasetById: testDependencies.getDatasetById,
    assertMembershipFn: testDependencies.assertMembershipFn,
    assertRelationsFn: testDependencies.assertRelationsFn,
  };
}

type FreshSnapshotLookupOptions = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  kind: "binding" | "found";
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision: string | null;
}>;

function _readFreshVerifiedSnapshot<Data>(
  options: FreshSnapshotLookupOptions,
): Readonly<{ hit: true; value: Data } | { hit: false }> {
  const { queryClient, kind, ticket, bindingRevision } = options;
  const prepared = LocationSnapshots.prepareQueryBeforeFetch(options);
  const expectedRevision = kind === "found" ? bindingRevision : undefined;
  const proof =
    prepared !== undefined ? LocationSnapshots.getProof(prepared) : undefined;
  if (
    prepared !== undefined &&
    proof !== undefined &&
    LocationSnapshots.hasMatchingProof({
      queryClient,
      query: prepared,
      kind,
      ticket,
      bindingRevision: expectedRevision,
    }) &&
    isSnapshotProofFreshByTime({ queryClient, query: prepared, proof })
  ) {
    LocationReadScope.assertCurrent(ticket);
    return {
      hit: true,
      value: proof.snapshotValue as Data,
    };
  }
  return { hit: false };
}

function _assertLiveProofAfterFetch(
  options: FreshSnapshotLookupOptions,
): void {
  LocationReadScope.assertCurrent(options.ticket);
  const liveQuery = options.queryClient.getQueryCache().find({
    queryKey: options.queryKey,
  });
  const expectedRevision =
    options.kind === "found" ? options.bindingRevision : undefined;
  if (
    liveQuery === undefined ||
    !LocationSnapshots.hasMatchingProof({
      queryClient: options.queryClient,
      query: liveQuery,
      kind: options.kind,
      ticket: options.ticket,
      bindingRevision: expectedRevision,
    })
  ) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
}

async function _readScopedLocationSnapshot<Data>(
  options: TicketReadOptions<Data>,
): Promise<Data> {
  const { queryClient, queryKey, kind, ticket, bindingRevision, executeFetch } =
    options;
  LocationReadScope.assertCurrent(ticket);
  LocationSnapshots.ensureObserved(queryClient);
  const fresh = _readFreshVerifiedSnapshot<Data>(options);
  if (fresh.hit) {
    return fresh.value;
  }
  const expectedRevision = kind === "found" ? bindingRevision : undefined;
  try {
    const result = await queryClient.fetchQuery({
      queryKey,
      meta: { persist: false },
      structuralSharing: false,
      staleTime: (query) => {
        const proof = LocationSnapshots.getProof(query);
        return proof !== undefined &&
          LocationSnapshots.hasMatchingProof({
            queryClient,
            query,
            kind,
            ticket,
            bindingRevision: expectedRevision,
          }) &&
          isSnapshotProofFreshByTime({ queryClient, query, proof })
          ? Number.POSITIVE_INFINITY
          : Number.NEGATIVE_INFINITY;
      },
      queryFn: executeFetch,
    });
    _assertLiveProofAfterFetch(options);
    return result;
  } catch (error) {
    if (!LocationReadScope.isCurrent(ticket)) {
      LocationReadScope.assertCurrent(ticket);
    }
    throw LocationSnapshots.normalizeError({ error, kind });
  }
}

async function _readGeocodingBindingWithClient(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    queryClient: QueryClient;
    excludeFoundQuery?: Query;
  }>,
): Promise<DatasetGeocodingBinding.T | null> {
  const { ticket, queryClient, excludeFoundQuery } = options;
  const queryKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
    datasetId: ticket.datasetId,
  });
  return await _readScopedLocationSnapshot<DatasetGeocodingBinding.T | null>({
    queryClient,
    queryKey,
    kind: "binding",
    ticket,
    bindingRevision: null,
    executeFetch: (context) => {
      return executeBindingRead({
        queryClient: context.client,
        queryKey,
        ticket,
        signal: context.signal,
        excludeFoundQuery,
        dependencies: _getExecutorDependencies(),
      });
    },
  });
}

async function _readFoundLocationsWithClient(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    binding: Readonly<DatasetGeocodingBinding.T> | null;
    queryClient: QueryClient;
  }>,
): Promise<GeocodedAddress.T[]> {
  const { ticket, binding, queryClient } = options;
  LocationReadScope.assertCurrent(ticket);
  LocationSnapshots.ensureObserved(queryClient);
  if (binding === null || binding === undefined) {
    LocationSnapshots.clearFoundQueriesForUnboundDataset({
      queryClient,
      datasetId: ticket.datasetId,
      ticket,
    });
    return EMPTY_FOUND_LOCATIONS;
  }
  const validatedBinding = LocationSnapshots.validateAndFreezeBinding({
    binding,
    ticket,
  })!;
  const queryKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
    datasetId: ticket.datasetId,
  });
  return await _readScopedLocationSnapshot<GeocodedAddress.T[]>({
    queryClient,
    queryKey,
    kind: "found",
    ticket,
    bindingRevision: getGeocodingBindingRevision(validatedBinding),
    executeFetch: (context) => {
      return executeFoundLocationsRead({
        queryClient: context.client,
        queryKey,
        ticket,
        binding: validatedBinding,
        signal: context.signal,
        dependencies: _getExecutorDependencies(),
      });
    },
  });
}

/**
 * Reads fresh dataset columns when invalidated or stale and falls back to the
 * cached rows on failure, so ordinary column replacements keep working through
 * a dropped request. Never used for location settings or found locations.
 */
async function _fetchOrCachedOrdinary<Row>(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: QueryKey;
    fetch: () => Promise<Row[]>;
  }>,
): Promise<Row[]> {
  try {
    return await options.fetch();
  } catch (error) {
    const cachedRows = options.queryClient.getQueryData<Row[]>(
      options.queryKey,
    );
    if (cachedRows === undefined) {
      throw error;
    }
    return cachedRows;
  }
}

async function _readDatasetColumns(
  datasetIds: readonly Dataset.Id[],
): Promise<DatasetColumn.T[] | undefined> {
  if (datasetIds.length === 0) {
    return [];
  }
  const queryClient = _getQueryClient();
  LocationSnapshots.ensureObserved(queryClient);
  const params = where("dataset_id", "in", datasetIds);
  const queryKey = DatasetColumnClient.QueryKeys.getAll(params);
  const readOverride = testDependencies.getDatasetColumns;
  try {
    return await _fetchOrCachedOrdinary({
      queryClient,
      queryKey,
      fetch: () => {
        return readOverride !== undefined
          ? queryClient.fetchQuery({
              queryKey,
              queryFn: () => {
                return readOverride(datasetIds);
              },
            })
          : DatasetColumnClient.withCache(queryClient)
              .withFetchQuery()
              .getAll(params);
      },
    });
  } catch (error) {
    Logger.error(
      "Could not read dataset columns; the datasets load with no replacements",
      { error },
    );
    return undefined;
  }
}

const builderRuntime = {
  getQueryClient: _getQueryClient,
  getAuthDependencies: _getAuthDependencies,
  getExecutorDependencies: _getExecutorDependencies,
  readGeocodingBindingWithClient: _readGeocodingBindingWithClient,
};

/**
 * Shared authorized catalog readers for dataset columns, location settings,
 * and complete found-location snapshots.
 *
 * Used by query runners, `loadColumnReplacements`, and React location screens
 * so every reader shares one validated TanStack Query cache entry per exact
 * scope without disk persistence or cross-user leakage.
 */
export const CatalogReads = {
  /** Builds guarded TanStack query options for a dataset's location settings. */
  getGeocodingBindingQuery: (
    datasetId: Dataset.Id,
  ): CatalogQuery<DatasetGeocodingBinding.T | null> => {
    return buildGeocodingBindingQuery({ datasetId, runtime: builderRuntime });
  },
  /** Builds guarded TanStack query options for a dataset's found locations. */
  getFoundLocationsQuery: (
    datasetId: Dataset.Id,
  ): CatalogQuery<GeocodedAddress.T[]> => {
    return buildFoundLocationsQuery({ datasetId, runtime: builderRuntime });
  },
  /** Reads a dataset's validated location settings under an authorized ticket. */
  readGeocodingBinding: (
    ticket: Readonly<LocationReadScopeTicket>,
  ): Promise<DatasetGeocodingBinding.T | null> => {
    return _readGeocodingBindingWithClient({
      ticket,
      queryClient: _getQueryClient(),
    });
  },
  /** Reads a dataset's validated found locations under an authorized ticket. */
  readFoundLocations: (
    ticket: Readonly<LocationReadScopeTicket>,
    binding: Readonly<DatasetGeocodingBinding.T> | null,
  ): Promise<GeocodedAddress.T[]> => {
    return _readFoundLocationsWithClient({
      ticket,
      binding,
      queryClient: _getQueryClient(),
    });
  },
  /** Reads dataset columns with ordinary cache fallback on failure. */
  readDatasetColumns: _readDatasetColumns,
  /** Overrides runtime collaborators for deterministic tests. */
  setDependenciesForTest: (overrides: CatalogReadsTestDependencies): void => {
    testDependencies = { ...testDependencies, ...overrides };
  },
  /** Resets module dependency overrides and snapshot state between tests. */
  resetForTest: (): void => {
    testDependencies = {};
    LocationSnapshots.resetForTest();
  },
};
