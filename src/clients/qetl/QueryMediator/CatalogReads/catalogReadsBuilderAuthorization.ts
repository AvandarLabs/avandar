/**
 * Authorizes a dataset-only location query before its builder reads or reuses
 * anything, and checks the attempt is still current.
 */

import { authorizeDatasetOnlyLocationRead } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type {
  AuthorizeQueryFnOptions,
  RunBuilderQueryFnOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationBuilderDiscardGuard } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Query } from "@tanstack/react-query";

type PreparedBuilderQuery = Readonly<{
  liveQuery: Query | undefined;
  isExplicitRefetch: boolean;
  builderGuard: LocationBuilderDiscardGuard;
  ticket: LocationReadScopeTicket;
}>;

/** Throws once the builder's query is aborted or its access moved on. */
export function assertBuilderAttemptCurrent(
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

/** Captures the builder's discard guard and authorizes its dataset read. */
export async function prepareAndAuthorizeBuilderQuery(
  options: RunBuilderQueryFnOptions & Readonly<{ kind: "binding" | "found" }>,
): Promise<PreparedBuilderQuery> {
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
  assertBuilderAttemptCurrent({
    builderGuard,
    signal: options.signal,
    kind: options.kind,
  });
  return { liveQuery, isExplicitRefetch, builderGuard, ticket };
}
