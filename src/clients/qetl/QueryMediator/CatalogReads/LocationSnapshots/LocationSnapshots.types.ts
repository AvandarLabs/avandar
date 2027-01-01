/**
 * Types shared across `LocationSnapshots` validation, WeakMap proof tracking,
 * in-flight request guards, and QueryCache lifecycle observation.
 */

import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

/** Identifies which location catalog entity a snapshot proof protects. */
export type LocationSnapshotKind = "binding" | "found";

/** Frozen value stored inside a verified location snapshot proof. */
export type LocationSnapshotValue =
  | DatasetGeocodingBinding.T
  | null
  | readonly GeocodedAddress.T[];

/** Lightweight consumption proof capturing snapshot epochs and binding rev. */
export type LocationSnapshotConsumptionProof = Readonly<{
  kind: LocationSnapshotKind;
  datasetId: Dataset.Id;
  snapshotEpoch: number;
  foundEpoch: number;
  bindingRevision: string | null;
  requestId: number;
}>;

/** Scope and revision proof attached weakly to a cached location Query. */
export type LocationSnapshotProof = Readonly<{
  kind: LocationSnapshotKind;
  userId: User.Id;
  workspaceId: Workspace.Id;
  datasetId: Dataset.Id;
  sessionGeneration: number;
  workspaceEpoch: number;
  datasetEpoch: number;
  snapshotEpoch: number;
  foundEpoch: number;
  platform: Platform;
  bindingRevision: string | null;
  dataUpdateCount: number;
  requestId: number;
  fetchedAt: number;
  snapshotValue: LocationSnapshotValue;
}>;

/** Staged proof waiting to promote synchronously when `query.setData` runs. */
export type PendingLocationSnapshot = Readonly<{
  kind: LocationSnapshotKind;
  ticket: LocationReadScopeTicket;
  workspaceEpoch: number;
  snapshotEpoch: number;
  foundEpoch: number;
  bindingRevision: string | null;
  requestId: number;
  fetchedAt: number;
  snapshotValue: LocationSnapshotValue;
}>;

/** Active fetch identity stored weakly on a Query for scope-safe dedupe. */
export type InFlightLocationRequest = Readonly<{
  requestId: number;
  kind: LocationSnapshotKind;
  ticket: LocationReadScopeTicket;
  workspaceEpoch: number;
  snapshotEpoch: number;
  foundEpoch: number;
  bindingRevision: string | null;
}>;

/** Captured request context checked before completion, fallback, or use. */
export type LocationSnapshotRequestToken = Readonly<{
  requestId: number;
  kind: LocationSnapshotKind;
  queryKey: QueryKey;
  liveQuery: Query;
  ticket: LocationReadScopeTicket;
  workspaceEpoch: number;
  snapshotEpoch: number;
  foundEpoch: number;
  bindingRevision: string | null;
  priorValidProof: LocationSnapshotProof | undefined;
}>;

/** Pre-token guard checked before discarding a dataset-only builder Query. */
export type LocationBuilderDiscardGuard = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  liveQuery: Query | undefined;
  kind: LocationSnapshotKind;
  datasetId: Dataset.Id;
  guardRequestId: number;
  snapshotEpoch: number;
  foundEpoch: number;
}>;

/** Options for matching a Query's snapshot proof against a ticket. */
export type MatchProofOptions = Readonly<{
  queryClient: QueryClient;
  query: Query;
  kind: LocationSnapshotKind;
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision?: string | null;
}>;

/** Options for preparing or beginning a guarded location snapshot request. */
export type LocationSnapshotRequestOptions = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  kind: LocationSnapshotKind;
  ticket: Readonly<LocationReadScopeTicket>;
  bindingRevision: string | null;
  signal?: AbortSignal;
}>;

/** Options for selecting observer data gated by a current snapshot proof. */
export type SelectVerifiedSnapshotOptions<Data> = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  kind: LocationSnapshotKind;
  datasetId: Dataset.Id;
  data: Data;
}>;

/** Options for capturing a pre-token monotone guard on a builder fetch. */
export type CaptureBuilderGuardOptions = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  liveQuery: Query | undefined;
  kind: LocationSnapshotKind;
  datasetId: Dataset.Id;
}>;

/** Options for applying binding revision transitions on snapshot publish. */
export type ApplyBindingTransitionOptions = Readonly<{
  queryClient: QueryClient;
  token: LocationSnapshotRequestToken;
  bindingRevision: string | null;
  excludeFoundQuery?: Query;
  hasMatchingProof: (options: MatchProofOptions) => boolean;
}>;

/** Options for staging a verified location snapshot publication. */
export type StageLocationSnapshotOptions<Value extends LocationSnapshotValue> =
  Readonly<{
    queryClient: QueryClient;
    token: LocationSnapshotRequestToken;
    snapshotValue: Value;
    bindingRevision: string | null;
    fetchedAt?: number;
    excludeFoundQuery?: Query;
    skipBindingTransition?: boolean;
  }>;
