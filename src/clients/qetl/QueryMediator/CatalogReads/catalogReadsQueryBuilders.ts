/**
 * Dataset-only TanStack query builders (`getGeocodingBindingQuery` and
 * `getFoundLocationsQuery`) backing `CatalogReads` for React components and
 * `fetchQuery` callers.
 */

import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import {
  authorizeDatasetOnlyLocationRead,
  getEffectiveDefaultStaleTime,
  hasFreshDatasetOnlyAuthorization,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import {
  executeBindingRead,
  executeFoundLocationsRead,
  executeUnboundFoundLocationsRead,
  reuseVerifiedFreshSnapshot,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsExecutors";
import {
  getGeocodingBindingRevision,
  LocationSnapshots,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type {
  CatalogQuery,
  CatalogQueryBuilderRuntime,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";
import type { DatasetOnlyAuthorizationDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

type BuilderStaleTimeOptions = Readonly<{
  queryClient: QueryClient;
  query: Query;
  kind: "binding" | "found";
  datasetId: Dataset.Id;
  authDependencies: DatasetOnlyAuthorizationDependencies;
}>;

type AuthorizeQueryFnOptions = Readonly<{
  datasetId: Dataset.Id;
  queryClient: QueryClient;
  liveQuery: Query | undefined;
  kind: "binding" | "found";
  authDependencies: DatasetOnlyAuthorizationDependencies;
}>;

type TryReuseFreshOptions = Readonly<{
  wasAuthReverify: boolean;
  liveQuery: Query | undefined;
  queryClient: QueryClient;
  queryKey: QueryKey;
  kind: "binding" | "found";
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision?: string | null;
  signal?: AbortSignal;
}>;

type RunBuilderQueryFnOptions = Readonly<{
  datasetId: Dataset.Id;
  queryKey: QueryKey;
  activeClient: QueryClient;
  signal?: AbortSignal;
  runtime: CatalogQueryBuilderRuntime;
}>;

type BuildSharedCatalogQueryOptions<Data> = Readonly<{
  datasetId: Dataset.Id;
  queryKey: QueryKey;
  kind: "binding" | "found";
  runtime: CatalogQueryBuilderRuntime;
  runQueryFn: (options: RunBuilderQueryFnOptions) => Promise<Data>;
}>;

function _isBindingFreshForFoundQuery(
  options: Readonly<{ queryClient: QueryClient; datasetId: Dataset.Id }>,
): boolean {
  const { queryClient, datasetId } = options;
  const bindingQuery = queryClient.getQueryCache().find({
    queryKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId,
    }),
  });
  return (
    bindingQuery !== undefined &&
    LocationSnapshots.hasValidObserverProof({
      queryClient,
      query: bindingQuery,
      kind: "binding",
      datasetId,
    }) &&
    !bindingQuery.isStaleByTime(
      getEffectiveDefaultStaleTime({ queryClient, query: bindingQuery }),
    )
  );
}

function _computeBuilderStaleTime(options: BuilderStaleTimeOptions): number {
  const { queryClient, query, kind, datasetId, authDependencies } = options;
  LocationSnapshots.ensureObserved(queryClient);
  if (
    !LocationSnapshots.hasValidObserverProof({
      queryClient,
      query,
      kind,
      datasetId,
    })
  ) {
    return Number.NEGATIVE_INFINITY;
  }
  const defaultStaleTime = getEffectiveDefaultStaleTime({ queryClient, query });
  if (
    kind === "found" &&
    !_isBindingFreshForFoundQuery({ queryClient, datasetId })
  ) {
    return Number.NEGATIVE_INFINITY;
  }
  const proof = LocationSnapshots.getProof(query);
  if (
    proof !== undefined &&
    !hasFreshDatasetOnlyAuthorization({
      queryClient,
      proof,
      dependencies: authDependencies,
    })
  ) {
    if (!query.isStaleByTime(defaultStaleTime)) {
      LocationSnapshots.markPendingAuthReverify(query);
    }
    return Number.NEGATIVE_INFINITY;
  }
  return defaultStaleTime;
}

async function _authorizeInsideQueryFn(
  options: AuthorizeQueryFnOptions,
): Promise<LocationReadScopeTicket> {
  try {
    return await authorizeDatasetOnlyLocationRead({
      datasetId: options.datasetId,
      queryClient: options.queryClient,
      liveQuery: options.liveQuery,
      dependencies: options.authDependencies,
    });
  } catch (error) {
    LocationSnapshots.discardOnUnsafeFailure({ query: options.liveQuery });
    throw LocationSnapshots.normalizeError({ error, kind: options.kind });
  }
}

function _tryReuseFreshSnapshot<
  Value extends DatasetGeocodingBinding.T | null | GeocodedAddress.T[],
>(options: TryReuseFreshOptions): Value | undefined {
  const { wasAuthReverify, liveQuery, queryClient, kind, ticket } = options;
  if (
    !wasAuthReverify ||
    liveQuery === undefined ||
    !LocationSnapshots.hasMatchingProof({
      queryClient,
      query: liveQuery,
      kind,
      ticket,
      bindingRevision: options.bindingRevision,
    }) ||
    liveQuery.isStaleByTime(
      getEffectiveDefaultStaleTime({ queryClient, query: liveQuery }),
    )
  ) {
    return undefined;
  }
  const proof = LocationSnapshots.getProof(liveQuery)!;
  return reuseVerifiedFreshSnapshot({
    queryClient,
    queryKey: options.queryKey,
    kind,
    ticket,
    bindingRevision: options.bindingRevision ?? proof.bindingRevision,
    value: proof.snapshotValue as Value,
    signal: options.signal,
  });
}

async function _prepareAndAuthorizeBuilderQuery(
  options: RunBuilderQueryFnOptions & Readonly<{ kind: "binding" | "found" }>,
) {
  LocationSnapshots.ensureObserved(options.activeClient);
  const liveQuery = options.activeClient.getQueryCache().find({
    queryKey: options.queryKey,
  });
  const wasAuthReverify =
    liveQuery !== undefined &&
    LocationSnapshots.consumePendingAuthReverify(liveQuery);
  const ticket = await _authorizeInsideQueryFn({
    datasetId: options.datasetId,
    queryClient: options.activeClient,
    liveQuery,
    kind: options.kind,
    authDependencies: options.runtime.getAuthDependencies(),
  });
  return { liveQuery, wasAuthReverify, ticket };
}

async function _runBindingBuilderQueryFn(
  options: RunBuilderQueryFnOptions,
): Promise<DatasetGeocodingBinding.T | null> {
  const { queryKey, activeClient, signal, runtime } = options;
  const { liveQuery, wasAuthReverify, ticket } =
    await _prepareAndAuthorizeBuilderQuery({ ...options, kind: "binding" });
  const reused = _tryReuseFreshSnapshot<DatasetGeocodingBinding.T | null>({
    wasAuthReverify,
    liveQuery,
    queryClient: activeClient,
    queryKey,
    kind: "binding",
    ticket,
    signal,
  });
  return (
    reused ??
    (await executeBindingRead({
      queryClient: activeClient,
      queryKey,
      ticket,
      signal,
      dependencies: runtime.getExecutorDependencies(),
    }))
  );
}

async function _readBindingForFoundBuilder(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    activeClient: QueryClient;
    liveQuery: Query | undefined;
    runtime: CatalogQueryBuilderRuntime;
  }>,
): Promise<DatasetGeocodingBinding.T | null> {
  try {
    return await options.runtime.readGeocodingBindingWithClient({
      ticket: options.ticket,
      queryClient: options.activeClient,
    });
  } catch (error) {
    LocationSnapshots.discardOnUnsafeFailure({ query: options.liveQuery });
    throw error;
  }
}

async function _runFoundBuilderQueryFn(
  options: RunBuilderQueryFnOptions,
): Promise<GeocodedAddress.T[]> {
  const { queryKey, activeClient, signal, runtime } = options;
  const { liveQuery, wasAuthReverify, ticket } =
    await _prepareAndAuthorizeBuilderQuery({ ...options, kind: "found" });
  const binding = await _readBindingForFoundBuilder({
    ticket,
    activeClient,
    liveQuery,
    runtime,
  });
  if (binding === null) {
    return executeUnboundFoundLocationsRead({
      queryClient: activeClient,
      queryKey,
      ticket,
      signal,
    });
  }
  const reused = _tryReuseFreshSnapshot<GeocodedAddress.T[]>({
    wasAuthReverify,
    liveQuery,
    queryClient: activeClient,
    queryKey,
    kind: "found",
    ticket,
    bindingRevision: getGeocodingBindingRevision(binding),
    signal,
  });
  return (
    reused ??
    (await executeFoundLocationsRead({
      queryClient: activeClient,
      queryKey,
      ticket,
      binding,
      signal,
      dependencies: runtime.getExecutorDependencies(),
    }))
  );
}

function _buildSharedCatalogQuery<Data>(
  options: BuildSharedCatalogQueryOptions<Data>,
): CatalogQuery<Data> {
  const { datasetId, queryKey, kind, runtime, runQueryFn } = options;
  let activeClient = runtime.getQueryClient();
  LocationSnapshots.ensureObserved(activeClient);
  return {
    queryKey,
    meta: { persist: false },
    structuralSharing: false,
    staleTime: (query) => {
      return _computeBuilderStaleTime({
        queryClient: activeClient,
        query,
        kind,
        datasetId,
        authDependencies: runtime.getAuthDependencies(),
      });
    },
    select: (data) => {
      return LocationSnapshots.selectVerifiedSnapshot({
        queryClient: activeClient,
        queryKey,
        kind,
        datasetId,
        data,
      });
    },
    queryFn: async (context) => {
      activeClient = context?.client ?? runtime.getQueryClient();
      return await runQueryFn({
        datasetId,
        queryKey,
        activeClient,
        signal: context?.signal,
        runtime,
      });
    },
  };
}

/** Builds the guarded TanStack query options for a dataset's location settings. */
export function buildGeocodingBindingQuery(
  options: Readonly<{
    datasetId: Dataset.Id;
    runtime: CatalogQueryBuilderRuntime;
  }>,
): CatalogQuery<DatasetGeocodingBinding.T | null> {
  return _buildSharedCatalogQuery({
    datasetId: options.datasetId,
    queryKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: options.datasetId,
    }),
    kind: "binding",
    runtime: options.runtime,
    runQueryFn: _runBindingBuilderQueryFn,
  });
}

/** Builds the guarded TanStack query options for a dataset's found locations. */
export function buildFoundLocationsQuery(
  options: Readonly<{
    datasetId: Dataset.Id;
    runtime: CatalogQueryBuilderRuntime;
  }>,
): CatalogQuery<GeocodedAddress.T[]> {
  return _buildSharedCatalogQuery({
    datasetId: options.datasetId,
    queryKey: GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: options.datasetId,
    }),
    kind: "found",
    runtime: options.runtime,
    runQueryFn: _runFoundBuilderQueryFn,
  });
}
