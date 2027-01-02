/**
 * Ticket-scoped TanStack Query snapshot execution and proof extraction shared
 * by `CatalogReads`.
 */

import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { isSnapshotProofFreshByTime } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type {
  CatalogQuery,
  FreshSnapshotLookupOptions,
  TicketReadOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads.types";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type {
  DefaultError,
  QueryClient,
  QueryFunctionContext,
  QueryKey,
  QueryOptions,
} from "@tanstack/react-query";

/** Snapshot value paired with its frozen consumption proof. */
export type ScopedLocationSnapshotResult<Data> = Readonly<{
  value: Data;
  proof: LocationSnapshotConsumptionProof;
}>;

function _readFreshVerifiedSnapshot<Data>(options: FreshSnapshotLookupOptions):
  | Readonly<{
      hit: true;
      value: Data;
      proof: LocationSnapshotConsumptionProof;
    }>
  | Readonly<{ hit: false }> {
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
      proof: LocationSnapshots.makeConsumptionProofFromSnapshotProof(proof),
    };
  }
  return { hit: false };
}

function _assertLiveProofAfterFetch(
  options: FreshSnapshotLookupOptions & Readonly<{ expectedValue: unknown }>,
): LocationSnapshotConsumptionProof {
  LocationReadScope.assertCurrent(options.ticket);
  const liveQuery = options.queryClient.getQueryCache().find({
    queryKey: options.queryKey,
  });
  const expectedRevision =
    options.kind === "found" ? options.bindingRevision : undefined;
  const liveProof =
    liveQuery !== undefined ? LocationSnapshots.getProof(liveQuery) : undefined;
  if (
    liveQuery === undefined ||
    liveProof === undefined ||
    !Object.is(liveProof.snapshotValue, options.expectedValue) ||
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
  return LocationSnapshots.makeConsumptionProofFromSnapshotProof(liveProof);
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

/**
 * Runs the ticket's fetch, or waits on one already pending for the same query,
 * and ends access if the server refuses it. Changed access cancels the fetch,
 * so its request is also watched until the server answers.
 */
function _fetchUnderTicket<Data>(
  options: TicketReadOptions<Data>,
): Promise<Data> {
  const { queryClient, queryKey, ticket, buildDatasetQuery } = options;
  let request: Promise<Data> | undefined;
  return LocationReadScope.runRefusableRead({
    ticket,
    getQuery: () => {
      return queryClient.getQueryCache().find({ queryKey });
    },
    getRequest: () => {
      return request;
    },
    read: () => {
      return queryClient.fetchQuery({
        queryKey,
        meta: { persist: false },
        structuralSharing: false,
        staleTime: Number.NEGATIVE_INFINITY,
        retry: false,
        queryFn: _createSingleUseRunnerQueryFn({
          queryClient,
          queryKey,
          executeFetch: (context) => {
            request = options.executeFetch(context);
            return request;
          },
          buildDatasetQuery,
        }),
      });
    },
  });
}

/**
 * Reads a ticket-scoped location snapshot from the shared TanStack QueryCache,
 * returning both the frozen value and its current consumption proof.
 */
export async function readScopedLocationSnapshot<Data>(
  options: TicketReadOptions<Data>,
): Promise<ScopedLocationSnapshotResult<Data>> {
  const { queryClient, queryKey, kind, ticket, buildDatasetQuery } = options;
  LocationReadScope.assertCurrent(ticket);
  LocationSnapshots.ensureObserved(queryClient);
  const fresh = _readFreshVerifiedSnapshot<Data>(options);
  if (fresh.hit) {
    return { value: fresh.value, proof: fresh.proof };
  }
  try {
    const result = await _fetchUnderTicket(options);
    const proof = _assertLiveProofAfterFetch({
      ...options,
      expectedValue: result,
    });
    return { value: result, proof };
  } catch (error) {
    const safeError = LocationSnapshots.normalizeError({ error, kind });
    // A refusal ended this ticket itself, so report it and not the change.
    if (getRefusedReadStatusFromError(safeError) === undefined) {
      LocationReadScope.assertCurrent(ticket);
    }
    throw safeError;
  } finally {
    _restoreSharedBuilderOptions({ queryClient, queryKey, buildDatasetQuery });
  }
}
