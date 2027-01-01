/**
 * Shared transport, validation, transient offline fallback, and guarded
 * unsafe-failure discard executors backing both ticket-scoped and
 * dataset-only `CatalogReads` entry points without recursive `fetchQuery`
 * calls.
 */

import {
  getTransientWebTransportReasonFromError,
  isTransientFoundLocationTransportError,
} from "@/clients/datasets/GeocodedAddressClient/awaitSanitizedFoundLocationWebCall";
import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  EMPTY_FOUND_LOCATIONS,
  getGeocodingBindingRevision,
  LocationSnapshots,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationSnapshotRequestToken } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

/** Transport collaborators invoked by the shared location read executors. */
export type LocationExecutorDependencies = Readonly<{
  isOnline: () => boolean;
  readBindingByDatasetId: (
    params: Readonly<{ datasetId: Dataset.Id }>,
  ) => Promise<DatasetGeocodingBinding.T | undefined>;
  readFoundLocationsByDatasetId: (
    params: Readonly<{ datasetId: Dataset.Id }>,
  ) => Promise<GeocodedAddress.T[]>;
}>;

/** Inputs for executing a guarded location settings fetch inside `queryFn`. */
export type ExecuteBindingReadOptions = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  ticket: Readonly<LocationReadScopeTicket>;
  signal?: AbortSignal;
  excludeFoundQuery?: Query;
  dependencies: LocationExecutorDependencies;
}>;

/** Inputs for executing a guarded found-locations fetch inside `queryFn`. */
export type ExecuteFoundLocationsReadOptions = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  ticket: Readonly<LocationReadScopeTicket>;
  binding: Readonly<DatasetGeocodingBinding.T>;
  signal?: AbortSignal;
  dependencies: LocationExecutorDependencies;
}>;

/** Inputs for re-staging a verified fresh snapshot after auth verification. */
export type ReuseVerifiedSnapshotOptions<
  Value extends DatasetGeocodingBinding.T | null | GeocodedAddress.T[],
> = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  kind: "binding" | "found";
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision: string | null;
  fetchedAt: number;
  value: Value;
  signal?: AbortSignal;
}>;

type FallbackOrThrowOptions = Readonly<{
  error: unknown;
  queryClient: QueryClient;
  token: LocationSnapshotRequestToken;
  signal: AbortSignal | undefined;
  isTransientTransportError: boolean;
  excludeFoundQuery?: Query;
}>;

function _attachAbortCleanup(
  options: Readonly<{
    queryClient: QueryClient;
    signal: AbortSignal | undefined;
    token: LocationSnapshotRequestToken;
  }>,
): () => void {
  const { queryClient, signal, token } = options;
  if (signal === undefined) {
    return () => {};
  }
  const onAbort = () => {
    LocationSnapshots.discardOnUnsafeFailure({ queryClient, token });
  };
  if (signal.aborted) {
    onAbort();
    return () => {};
  }
  signal.addEventListener("abort", onAbort, { once: true });
  return () => {
    signal.removeEventListener("abort", onAbort);
  };
}

function _canFallbackAfterError(options: FallbackOrThrowOptions): boolean {
  const { queryClient, token, signal, isTransientTransportError } = options;
  if (
    !isTransientTransportError ||
    token.priorValidProof === undefined ||
    token.ticket.platform !== "web" ||
    token.liveQuery.state.isInvalidated
  ) {
    return false;
  }
  try {
    LocationSnapshots.assertRequestCurrent({ queryClient, token, signal });
    return true;
  } catch {
    return false;
  }
}

function _fallbackOrThrowUnsafe<
  Value extends DatasetGeocodingBinding.T | null | GeocodedAddress.T[],
>(options: FallbackOrThrowOptions): Value {
  const { error, queryClient, token, excludeFoundQuery } = options;
  if (_canFallbackAfterError(options)) {
    const prior = token.priorValidProof!;
    return LocationSnapshots.stagePublication({
      queryClient,
      token,
      snapshotValue: prior.snapshotValue as Value,
      bindingRevision: prior.bindingRevision,
      fetchedAt: prior.fetchedAt,
      excludeFoundQuery,
      skipBindingTransition: true,
    });
  }
  LocationSnapshots.discardOnUnsafeFailure({ queryClient, token });
  // A refusal is reported even under a changed ticket: a 401 is about the
  // session, which may still be the one the ticket was captured in.
  if (getRefusedReadStatusFromError(error) === undefined) {
    LocationReadScope.assertCurrent(token.ticket);
  }
  throw LocationSnapshots.normalizeError({ error, kind: token.kind });
}

function _isTransientBindingTransportLoss(
  options: Readonly<{
    ticket: Readonly<LocationReadScopeTicket>;
    error: unknown;
    isOnline: () => boolean;
  }>,
): boolean {
  return (
    options.ticket.platform === "web" &&
    getTransientWebTransportReasonFromError({
      error: options.error,
      isOnline: options.isOnline(),
    }) !== undefined
  );
}

async function _fetchAndStageBinding(
  options: ExecuteBindingReadOptions &
    Readonly<{ token: LocationSnapshotRequestToken }>,
): Promise<DatasetGeocodingBinding.T | null> {
  const {
    queryClient,
    token,
    signal,
    dependencies,
    ticket,
    excludeFoundQuery,
  } = options;
  LocationSnapshots.assertRequestCurrent({ queryClient, token, signal });
  const raw = await dependencies.readBindingByDatasetId({
    datasetId: ticket.datasetId,
  });
  LocationSnapshots.assertRequestCurrent({ queryClient, token, signal });
  const frozen = LocationSnapshots.validateAndFreezeBinding({
    binding: raw,
    ticket,
  });
  return LocationSnapshots.stagePublication({
    queryClient,
    token,
    snapshotValue: frozen,
    bindingRevision: getGeocodingBindingRevision(frozen),
    fetchedAt: Date.now(),
    excludeFoundQuery,
  });
}

/**
 * Executes one guarded location settings fetch inside an active TanStack
 * `queryFn`, handling typed fetch loss at the `getByDatasetId` boundary and
 * discarding stale cache on any unsafe failure.
 */
export async function executeBindingRead(
  options: ExecuteBindingReadOptions,
): Promise<DatasetGeocodingBinding.T | null> {
  const { queryClient, queryKey, ticket, signal, excludeFoundQuery } = options;
  const token = LocationSnapshots.beginRequest({
    queryClient,
    queryKey,
    kind: "binding",
    ticket,
    bindingRevision: null,
    signal,
  });
  const detachAbort = _attachAbortCleanup({ queryClient, signal, token });
  try {
    return await _fetchAndStageBinding({ ...options, token });
  } catch (error) {
    return _fallbackOrThrowUnsafe<DatasetGeocodingBinding.T | null>({
      error,
      queryClient,
      token,
      signal,
      excludeFoundQuery,
      isTransientTransportError: _isTransientBindingTransportLoss({
        ticket,
        error,
        isOnline: options.dependencies.isOnline,
      }),
    });
  } finally {
    detachAbort();
    LocationSnapshots.finishRequest(token);
  }
}

/**
 * Publishes an authoritative empty found-location snapshot for a confirmed
 * unbound dataset without traversing the found-location transport.
 */
export function executeUnboundFoundLocationsRead(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: QueryKey;
    ticket: Readonly<LocationReadScopeTicket>;
    signal?: AbortSignal;
  }>,
): GeocodedAddress.T[] {
  const { queryClient, queryKey, ticket, signal } = options;
  const token = LocationSnapshots.beginRequest({
    queryClient,
    queryKey,
    kind: "found",
    ticket,
    bindingRevision: null,
    signal,
  });
  try {
    LocationSnapshots.assertRequestCurrent({ queryClient, token, signal });
    const fetchedAt =
      token.priorValidProof?.bindingRevision === null
        ? token.priorValidProof.fetchedAt
        : Date.now();
    return LocationSnapshots.stagePublication({
      queryClient,
      token,
      snapshotValue: EMPTY_FOUND_LOCATIONS,
      bindingRevision: null,
      fetchedAt,
    });
  } finally {
    LocationSnapshots.finishRequest(token);
  }
}

async function _fetchAndStageFoundRows(
  options: ExecuteFoundLocationsReadOptions &
    Readonly<{
      validated: Readonly<DatasetGeocodingBinding.T>;
      bindingRevision: string;
      token: LocationSnapshotRequestToken;
    }>,
): Promise<GeocodedAddress.T[]> {
  const { queryClient, token, signal, dependencies, ticket, validated } =
    options;
  LocationSnapshots.assertRequestCurrent({ queryClient, token, signal });
  const rawRows = await dependencies.readFoundLocationsByDatasetId({
    datasetId: ticket.datasetId,
  });
  LocationSnapshots.assertRequestCurrent({ queryClient, token, signal });
  const frozenRows = LocationSnapshots.validateAndFreezeFoundLocations({
    rows: rawRows,
    ticket,
    binding: validated,
  });
  return LocationSnapshots.stagePublication({
    queryClient,
    token,
    snapshotValue: frozenRows,
    bindingRevision: options.bindingRevision,
    fetchedAt: Date.now(),
  });
}

/**
 * Executes one guarded complete found-locations fetch inside an active
 * TanStack `queryFn`, reusing a verified warm snapshot solely on positively
 * identified transient initial web transport loss.
 */
export async function executeFoundLocationsRead(
  options: ExecuteFoundLocationsReadOptions,
): Promise<GeocodedAddress.T[]> {
  const { queryClient, queryKey, ticket, binding, signal } = options;
  const validated = LocationSnapshots.validateAndFreezeBinding({
    binding,
    ticket,
  })!;
  const bindingRevision = getGeocodingBindingRevision(validated);
  const token = LocationSnapshots.beginRequest({
    queryClient,
    queryKey,
    kind: "found",
    ticket,
    bindingRevision,
    signal,
  });
  const detachAbort = _attachAbortCleanup({ queryClient, signal, token });
  try {
    return await _fetchAndStageFoundRows({
      ...options,
      validated,
      bindingRevision,
      token,
    });
  } catch (error) {
    return _fallbackOrThrowUnsafe<GeocodedAddress.T[]>({
      error,
      queryClient,
      token,
      signal,
      isTransientTransportError:
        ticket.platform === "web" &&
        isTransientFoundLocationTransportError(error),
    });
  } finally {
    detachAbort();
    LocationSnapshots.finishRequest(token);
  }
}

/**
 * Re-stages an already verified, fresh snapshot after dataset-only
 * authorization succeeds without performing a duplicate network request or
 * extending the original transport `fetchedAt` timestamp.
 */
export function reuseVerifiedFreshSnapshot<
  Value extends DatasetGeocodingBinding.T | null | GeocodedAddress.T[],
>(options: ReuseVerifiedSnapshotOptions<Value>): Value {
  const {
    queryClient,
    queryKey,
    kind,
    ticket,
    bindingRevision,
    fetchedAt,
    value,
    signal,
  } = options;
  const token = LocationSnapshots.beginRequest({
    queryClient,
    queryKey,
    kind,
    ticket,
    bindingRevision,
    signal,
  });
  try {
    LocationSnapshots.assertRequestCurrent({ queryClient, token, signal });
    return LocationSnapshots.stagePublication({
      queryClient,
      token,
      snapshotValue: value,
      bindingRevision,
      fetchedAt,
      skipBindingTransition: true,
    });
  } finally {
    LocationSnapshots.finishRequest(token);
  }
}
