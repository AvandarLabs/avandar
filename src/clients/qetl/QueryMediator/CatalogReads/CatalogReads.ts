import { getIsOnline } from "@avandar/browser-utils";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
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
import { readDatasetColumnsWithFallback } from "@/clients/qetl/QueryMediator/CatalogReads/readDatasetColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type {
  CatalogQuery,
  CatalogReadsTestDependencies,
  FreshSnapshotLookupOptions,
  TicketReadOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  DefaultError,
  Query,
  QueryClient,
  QueryFunctionContext,
  QueryKey,
  QueryOptions,
} from "@tanstack/react-query";

export type {
  CatalogQuery,
  CatalogReadsTestDependencies,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";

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

function _readFreshVerifiedSnapshot<Data>(
  options: FreshSnapshotLookupOptions,
): { hit: true; value: Data } | { hit: false } {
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
    return { hit: true, value: proof.snapshotValue as Data };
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

function _restoreSharedBuilderOptions<Data>(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: QueryKey;
    buildDatasetQuery: () => CatalogQuery<Data>;
  }>,
): void {
  const { queryClient, queryKey, buildDatasetQuery } = options;
  const liveQuery = queryClient.getQueryCache().find<Data>({ queryKey });
  if (liveQuery === undefined) {
    return;
  }
  const observerWithFn = liveQuery.observers.find((observer) => {
    return typeof observer.options.queryFn === "function";
  });
  const restoredOptions: QueryOptions<Data, DefaultError, Data, QueryKey> =
    observerWithFn !== undefined
      ? observerWithFn.options
      : queryClient.defaultQueryOptions<
          Data,
          DefaultError,
          Data | undefined,
          Data,
          QueryKey
        >(buildDatasetQuery());
  liveQuery.setOptions(restoredOptions);
}

function _createSingleUseRunnerQueryFn<Data>(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: QueryKey;
    executeFetch: (context: QueryFunctionContext) => Promise<Data>;
    buildDatasetQuery: () => CatalogQuery<Data>;
  }>,
): (context: QueryFunctionContext) => Promise<Data> {
  const { queryClient, queryKey, executeFetch, buildDatasetQuery } = options;
  let runnerInvocationConsumed = false;
  let runnerSignal: AbortSignal | undefined;
  return async (context) => {
    if (
      !runnerInvocationConsumed ||
      (runnerSignal !== undefined && context.signal === runnerSignal)
    ) {
      runnerInvocationConsumed = true;
      runnerSignal = context.signal;
      return await executeFetch(context);
    }
    const liveQuery = (context.client ?? queryClient)
      .getQueryCache()
      .find({ queryKey });
    if (liveQuery !== undefined) {
      LocationSnapshots.setExplicitRefetch({
        query: liveQuery,
        isExplicitRefetch: true,
      });
    }
    return await buildDatasetQuery().queryFn(context);
  };
}

async function _readScopedLocationSnapshot<Data>(
  options: TicketReadOptions<Data>,
): Promise<Data> {
  const { queryClient, queryKey, kind, ticket, buildDatasetQuery } = options;
  LocationReadScope.assertCurrent(ticket);
  LocationSnapshots.ensureObserved(queryClient);
  const fresh = _readFreshVerifiedSnapshot<Data>(options);
  if (fresh.hit) {
    return fresh.value;
  }
  const guardedQueryFn = _createSingleUseRunnerQueryFn({
    queryClient,
    queryKey,
    executeFetch: options.executeFetch,
    buildDatasetQuery,
  });
  try {
    const result = await queryClient.fetchQuery({
      queryKey,
      meta: { persist: false },
      structuralSharing: false,
      staleTime: Number.NEGATIVE_INFINITY,
      retry: false,
      queryFn: guardedQueryFn,
    });
    _assertLiveProofAfterFetch(options);
    return result;
  } catch (error) {
    if (!LocationReadScope.isCurrent(ticket)) {
      LocationReadScope.assertCurrent(ticket);
    }
    throw LocationSnapshots.normalizeError({ error, kind });
  } finally {
    _restoreSharedBuilderOptions({ queryClient, queryKey, buildDatasetQuery });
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
    buildDatasetQuery: () => {
      return _getGeocodingBindingQuery(ticket.datasetId);
    },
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

async function _readBoundFoundLocations(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    binding: Readonly<DatasetGeocodingBinding.T>;
    queryClient: QueryClient;
  }>,
): Promise<GeocodedAddress.T[]> {
  const { ticket, binding, queryClient } = options;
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
    buildDatasetQuery: () => {
      return _getFoundLocationsQuery(ticket.datasetId);
    },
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
  return await _readBoundFoundLocations({ ticket, binding, queryClient });
}

async function _readDatasetColumns(
  datasetIds: readonly Dataset.Id[],
  options?: Readonly<{ allowStaleFallback?: boolean }>,
): Promise<DatasetColumn.T[] | undefined> {
  return await readDatasetColumnsWithFallback({
    datasetIds,
    queryClient: _getQueryClient(),
    allowStaleFallback: options?.allowStaleFallback,
    readOverride: testDependencies.getDatasetColumns,
  });
}

const builderRuntime = {
  getQueryClient: _getQueryClient,
  getAuthDependencies: _getAuthDependencies,
  getExecutorDependencies: _getExecutorDependencies,
  readGeocodingBindingWithClient: _readGeocodingBindingWithClient,
};

function _getGeocodingBindingQuery(
  datasetId: Dataset.Id,
): CatalogQuery<DatasetGeocodingBinding.T | null> {
  return buildGeocodingBindingQuery({ datasetId, runtime: builderRuntime });
}

function _getFoundLocationsQuery(
  datasetId: Dataset.Id,
): CatalogQuery<GeocodedAddress.T[]> {
  return buildFoundLocationsQuery({ datasetId, runtime: builderRuntime });
}

/**
 * Shared authorized catalog readers for dataset columns, location settings,
 * and complete found-location snapshots.
 *
 * Used by query runners, `loadColumnReplacements`, and React location screens
 * so every reader shares one validated TanStack Query cache entry per exact
 * scope without disk persistence or cross-user leakage.
 */
export const CatalogReads = {
  /** Builds guarded query options for a dataset's location settings. */
  getGeocodingBindingQuery: _getGeocodingBindingQuery,
  /** Builds guarded TanStack query options for a dataset's found locations. */
  getFoundLocationsQuery: _getFoundLocationsQuery,
  /** Reads validated location settings under an authorized scope ticket. */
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
  /** Reads dataset columns with optional cache fallback on failure. */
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
