/**
 * Dataset-only TanStack query builders (`getGeocodingBindingQuery` and
 * `getFoundLocationsQuery`) backing `CatalogReads` for React components and
 * `fetchQuery` callers.
 */

import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import {
  authorizeDatasetOnlyLocationRead,
  isSnapshotProofFreshByTime,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import {
  executeBindingRead,
  executeFoundLocationsRead,
  executeUnboundFoundLocationsRead,
  reuseVerifiedFreshSnapshot,
} from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsExecutors";
import { runWithAuthorizingLocationQuery } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  getGeocodingBindingRevision,
  LocationSnapshots,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type {
  AuthorizeQueryFnOptions,
  BuildSharedCatalogQueryOptions,
  CatalogQuery,
  CatalogQueryBuilderRuntime,
  ReadBindingForFoundOptions,
  ReadOrReuseFoundRowsOptions,
  RunBuilderQueryFnOptions,
  TryReuseFreshOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationBuilderDiscardGuard } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Query } from "@tanstack/react-query";

function _assertBuilderAttemptCurrent(
  options: Readonly<{
    builderGuard: LocationBuilderDiscardGuard;
    signal: AbortSignal | undefined;
    kind: "binding" | "found";
    allowEpochAdvance?: boolean;
  }>,
): void {
  const { builderGuard, signal, kind, allowEpochAdvance } = options;
  if (signal?.aborted) {
    throw LocationSnapshots.normalizeError({
      error: new DOMException("Aborted", "AbortError"),
      kind,
    });
  }
  if (
    builderGuard.liveQuery !== undefined &&
    !LocationSnapshots.isBuilderGuardCurrent(builderGuard, {
      allowEpochAdvance,
    })
  ) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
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
    LocationSnapshots.discardBuilderOnUnsafeFailure(options.builderGuard);
    throw LocationSnapshots.normalizeError({ error, kind: options.kind });
  }
}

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

async function _prepareAndAuthorizeBuilderQuery(
  options: RunBuilderQueryFnOptions & Readonly<{ kind: "binding" | "found" }>,
) {
  LocationSnapshots.ensureObserved(options.activeClient);
  const liveQuery = options.activeClient.getQueryCache().find({
    queryKey: options.queryKey,
  });
  const isExplicitRefetch =
    liveQuery !== undefined &&
    LocationSnapshots.consumeExplicitRefetch(liveQuery);
  const builderGuard = LocationSnapshots.captureBuilderDiscardGuard({
    queryClient: options.activeClient,
    queryKey: options.queryKey,
    liveQuery,
    kind: options.kind,
    datasetId: options.datasetId,
  });
  const ticket = await _authorizeInsideQueryFn({
    datasetId: options.datasetId,
    queryClient: options.activeClient,
    liveQuery,
    kind: options.kind,
    builderGuard,
    authDependencies: options.runtime.getAuthDependencies(),
  });
  _assertBuilderAttemptCurrent({
    builderGuard,
    signal: options.signal,
    kind: options.kind,
  });
  return { liveQuery, isExplicitRefetch, builderGuard, ticket };
}

/** Runs a server read under `ticket`, ending access if it is refused. */
async function _readUnderTicket<Data>(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    liveQuery: Query | undefined;
    read: () => Promise<Data>;
  }>,
): Promise<Data> {
  const { ticket, liveQuery, read } = options;
  try {
    return await read();
  } catch (error) {
    LocationReadScope.revokeAfterRefusedRead({
      error,
      datasetIds: [ticket.datasetId],
      isScopeCurrent: () => {
        return LocationReadScope.isCurrent(ticket);
      },
      query: liveQuery,
    });
    throw error;
  }
}

async function _runBindingBuilderQueryFn(
  options: RunBuilderQueryFnOptions,
): Promise<DatasetGeocodingBinding.T | null> {
  const { queryKey, activeClient, signal, runtime } = options;
  const { liveQuery, isExplicitRefetch, ticket } =
    await _prepareAndAuthorizeBuilderQuery({ ...options, kind: "binding" });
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
    await _prepareAndAuthorizeBuilderQuery({ ...options, kind: "found" });
  const binding = await _readBindingForFoundBuilder({
    ticket,
    activeClient,
    liveQuery,
    builderGuard,
    runtime,
  });
  _assertBuilderAttemptCurrent({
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
