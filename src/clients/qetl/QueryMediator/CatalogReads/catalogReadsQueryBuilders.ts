/**
 * Dataset-only TanStack query builders (`getGeocodingBindingQuery` and
 * `getFoundLocationsQuery`) backing `CatalogReads` for React components and
 * `fetchQuery` callers.
 */

import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { isSnapshotProofFreshByTime } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import {
  assertBuilderAttemptCurrent,
  prepareAndAuthorizeBuilderQuery,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsBuilderAuthorization";
import {
  executeBindingRead,
  executeFoundLocationsRead,
  executeUnboundFoundLocationsRead,
  reuseVerifiedFreshSnapshot,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsExecutors";
import { runWithAuthorizingLocationQuery } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  getGeocodingBindingRevision,
  LocationSnapshots,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type {
  BuildSharedCatalogQueryOptions,
  CatalogQuery,
  CatalogQueryBuilderRuntime,
  ReadBindingForFoundOptions,
  ReadOrReuseFoundRowsOptions,
  RunBuilderQueryFnOptions,
  TryReuseFreshOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Query } from "@tanstack/react-query";

function _tryReuseFreshSnapshot<
  Value extends DatasetGeocodingBinding.T | null | GeocodedAddress.T[],
>(options: TryReuseFreshOptions): { hit: true; value: Value } | { hit: false } {
  const { isExplicitRefetch, liveQuery, queryClient, kind, ticket } = options;
  if (isExplicitRefetch || liveQuery === undefined) {
    return { hit: false };
  }
  const proof = LocationSnapshots.getProof(liveQuery);
  if (
    proof === undefined ||
    !LocationSnapshots.hasMatchingProof({
      queryClient,
      query: liveQuery,
      kind,
      ticket,
      bindingRevision: options.bindingRevision,
    }) ||
    !isSnapshotProofFreshByTime({ queryClient, query: liveQuery, proof })
  ) {
    return { hit: false };
  }
  return {
    hit: true,
    value: reuseVerifiedFreshSnapshot({
      queryClient,
      queryKey: options.queryKey,
      kind,
      ticket,
      bindingRevision: options.bindingRevision ?? proof.bindingRevision,
      fetchedAt: proof.fetchedAt,
      value: proof.snapshotValue as Value,
      signal: options.signal,
    }),
  };
}

/** Runs a server read under `ticket`, ending access if it is refused. */
function _readUnderTicket<Data>(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    liveQuery: Query | undefined;
    read: () => Promise<Data>;
  }>,
): Promise<Data> {
  const { ticket, liveQuery, read } = options;
  return LocationReadScope.runRefusableRead({
    ticket,
    getQuery: () => {
      return liveQuery;
    },
    read,
  });
}

async function _runBindingBuilderQueryFn(
  options: RunBuilderQueryFnOptions,
): Promise<DatasetGeocodingBinding.T | null> {
  const { queryKey, activeClient, signal, runtime } = options;
  const { liveQuery, isExplicitRefetch, ticket } =
    await prepareAndAuthorizeBuilderQuery({ ...options, kind: "binding" });
  const reused = _tryReuseFreshSnapshot<DatasetGeocodingBinding.T | null>({
    isExplicitRefetch,
    liveQuery,
    queryClient: activeClient,
    queryKey,
    kind: "binding",
    ticket,
    signal,
  });
  if (reused.hit) {
    return reused.value;
  }
  return await _readUnderTicket({
    ticket,
    liveQuery,
    read: () => {
      return executeBindingRead({
        queryClient: activeClient,
        queryKey,
        ticket,
        signal,
        dependencies: runtime.getExecutorDependencies(),
      });
    },
  });
}

async function _readBindingForFoundBuilder(
  options: ReadBindingForFoundOptions,
): Promise<DatasetGeocodingBinding.T | null> {
  try {
    // A refused settings read ends access, which would otherwise cancel this
    // found-locations query before it can report the refusal.
    return await runWithAuthorizingLocationQuery({
      query: options.liveQuery,
      run: () => {
        return LocationSnapshots.runWithFoundBuilderBootstrap({
          query: options.liveQuery,
          run: () => {
            return options.runtime.readGeocodingBindingWithClient({
              ticket: options.ticket,
              queryClient: options.activeClient,
              excludeFoundQuery: options.liveQuery,
            });
          },
        });
      },
    });
  } catch (error) {
    LocationSnapshots.discardBuilderOnUnsafeFailure(options.builderGuard);
    throw error;
  }
}

async function _readOrReuseFoundRows(
  options: ReadOrReuseFoundRowsOptions,
): Promise<GeocodedAddress.T[]> {
  const {
    isExplicitRefetch,
    liveQuery,
    activeClient,
    queryKey,
    ticket,
    binding,
    signal,
    runtime,
  } = options;
  const reused = _tryReuseFreshSnapshot<GeocodedAddress.T[]>({
    isExplicitRefetch,
    liveQuery,
    queryClient: activeClient,
    queryKey,
    kind: "found",
    ticket,
    bindingRevision: getGeocodingBindingRevision(binding),
    signal,
  });
  if (reused.hit) {
    return reused.value;
  }
  return await _readUnderTicket({
    ticket,
    liveQuery,
    read: () => {
      return executeFoundLocationsRead({
        queryClient: activeClient,
        queryKey,
        ticket,
        binding,
        signal,
        dependencies: runtime.getExecutorDependencies(),
      });
    },
  });
}

async function _runFoundBuilderQueryFn(
  options: RunBuilderQueryFnOptions,
): Promise<GeocodedAddress.T[]> {
  const { queryKey, activeClient, signal, runtime } = options;
  const { liveQuery, isExplicitRefetch, builderGuard, ticket } =
    await prepareAndAuthorizeBuilderQuery({ ...options, kind: "found" });
  const binding = await _readBindingForFoundBuilder({
    ticket,
    activeClient,
    liveQuery,
    builderGuard,
    runtime,
  });
  assertBuilderAttemptCurrent({
    builderGuard,
    signal,
    kind: "found",
    allowEpochAdvance: true,
  });
  LocationReadScope.assertCurrent(ticket);
  if (binding === null) {
    return executeUnboundFoundLocationsRead({
      queryClient: activeClient,
      queryKey,
      ticket,
      signal,
    });
  }
  return await _readOrReuseFoundRows({
    isExplicitRefetch,
    liveQuery,
    activeClient,
    queryKey,
    ticket,
    binding,
    signal,
    runtime,
  });
}

function _createExplicitRefetchBehavior<
  Data,
>(): CatalogQuery<Data>["behavior"] {
  return {
    onFetch: (context, query) => {
      const isExplicitRefetch =
        context.fetchOptions !== undefined ||
        ("refetchOnMount" in context.options &&
          context.options.refetchOnMount === "always");
      const originalFetchFn = context.fetchFn;
      context.fetchFn = () => {
        LocationSnapshots.setExplicitRefetch({
          query,
          isExplicitRefetch,
        });
        return originalFetchFn();
      };
    },
  };
}

function _makeSharedCatalogQueryFn<Data>(
  options: BuildSharedCatalogQueryOptions<Data>,
): CatalogQuery<Data>["queryFn"] {
  return async (context) => {
    const queryClient = context?.client ?? options.runtime.getQueryClient();
    return await options.runQueryFn({
      datasetId: options.datasetId,
      queryKey: options.queryKey,
      activeClient: queryClient,
      signal: context?.signal,
      runtime: options.runtime,
    });
  };
}

function _buildSharedCatalogQuery<Data>(
  options: BuildSharedCatalogQueryOptions<Data>,
): CatalogQuery<Data> {
  const { datasetId, queryKey, kind, runtime } = options;
  const activeClient = runtime.getQueryClient();
  LocationSnapshots.ensureObserved(activeClient);
  return {
    queryKey,
    meta: { persist: false },
    structuralSharing: false,
    // Always run `queryFn` so dataset-only readers verify live session,
    // membership, and per-relation access before reusing any fresh snapshot.
    staleTime: () => {
      LocationSnapshots.ensureObserved(activeClient);
      return Number.NEGATIVE_INFINITY;
    },
    behavior: _createExplicitRefetchBehavior<Data>(),
    select: (data) => {
      return LocationSnapshots.selectVerifiedSnapshot({
        queryClient: activeClient,
        queryKey,
        kind,
        datasetId,
        data,
      });
    },
    queryFn: _makeSharedCatalogQueryFn(options),
  };
}

/** Builds guarded TanStack query options for a dataset's location settings. */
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

/** Builds guarded TanStack query options for a dataset's found locations. */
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
