/**
 * Internal option and record types backing `locationPhysicalInvalidation`.
 */

import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DuckDbTableMethods } from "@/clients/DuckDbClient/duckDbClientMethods.types";

/** Metadata stored for a dataset loaded with joined location views. */
export type TrackedJoinedDatasetRecord = Readonly<{
  workspaceId: Workspace.Id | undefined;
  loadedSessionGeneration: number;
  loadedDatasetEpoch: number;
  loadSeq: number;
}>;

/** Scope granularity triggering a queued DuckDB physical cleanup. */
export type CleanupScopeKind = "session" | "workspace" | "dataset" | "joined";

/** Callback invoked when a leased physical drop fails inside cleanup. */
export type CleanupErrorCallback = (
  options: Readonly<{ datasetId: Dataset.Id; error: unknown }>,
) => void;

/** Collaborators required by physical invalidation cleanup functions. */
export type CleanupCollaborators = Readonly<{
  duckDbClient: Pick<DuckDbTableMethods, "dropTableViewAndFile">;
  onCleanupError?: CleanupErrorCallback;
}>;

/** Watermarks captured at revocation time to prevent dropping newer reloads. */
export type ReloadCheckOptions = Readonly<{
  datasetId: Dataset.Id;
  scope: CleanupScopeKind;
  obsoleteGeneration: number;
  obsoleteDatasetEpoch: number;
  obsoleteLoadSeq: number;
}>;

/** Inputs for scheduling one leased physical dataset drop. */
export type QueuedCleanupOptions = ReloadCheckOptions & CleanupCollaborators;

/** Inputs for finalizing state after a leased physical drop completes. */
export type FinalizeDropOptions = ReloadCheckOptions &
  Readonly<{ revocationSeq: number }>;

/** Inputs for invalidating and queuing cleanup for one revoked dataset. */
export type InvalidateDatasetCleanupOptions = CleanupCollaborators &
  Readonly<{
    datasetId: Dataset.Id;
    obsoleteGeneration: number;
    obsoleteDatasetEpoch: number;
  }>;

/** Inputs for invalidating and queuing cleanup for joined or session scopes. */
export type InvalidateJoinedDatasetsCleanupOptions = CleanupCollaborators &
  Readonly<{
    obsoleteGeneration: number;
    getDatasetEpoch: (datasetId: Dataset.Id) => number;
  }>;

/** Inputs for batch-queuing leased drops across a dataset list. */
export type QueueJoinedDatasetCleanupsOptions =
  InvalidateJoinedDatasetsCleanupOptions &
    Readonly<{
      datasetIds: readonly Dataset.Id[];
      scope: "session" | "joined" | "workspace";
    }>;

/** Inputs for invalidating and queuing cleanup for a denied workspace. */
export type InvalidateWorkspaceCleanupOptions = CleanupCollaborators &
  Readonly<{
    workspaceId: Workspace.Id;
    workspaceDatasetIds: readonly Dataset.Id[];
    obsoleteGeneration: number;
    getObsoleteDatasetEpoch: (datasetId: Dataset.Id) => number;
  }>;
