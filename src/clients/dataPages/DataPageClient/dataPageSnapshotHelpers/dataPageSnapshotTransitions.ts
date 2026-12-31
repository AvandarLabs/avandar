import { assertIsDefined } from "@avandar/utils";
import { uuid } from "$/lib/uuid";
import { DataPageSnapshotTransition } from "@/clients/dataPages/DataPageSnapshotTransition/DataPageSnapshotTransition";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { updateDataPageRowIfUnchanged } from "@/clients/dataPages/updateDataPageRowIfUnchanged";
import { PublicDatasetParquetStorageClient } from "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient";
import { SnapshotStorageUtils } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageMutationContext } from "@/clients/dataPages/DataPageClient/DataPageClient.types";
import type {
  PublishedVisibility,
  SnapshotBucketName,
} from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { ILogger } from "@avandar/logger";

/** Clears every snapshot-transition column on a data page row. */
export const CLEAR_SNAPSHOT_TRANSITION = {
  /** Snapshot transition kind exposed by `CLEAR_SNAPSHOT_TRANSITION`. */
  snapshotTransitionKind: undefined,
  /**
   * Snapshot transition prior revision exposed by `CLEAR_SNAPSHOT_TRANSITION`.
   */
  snapshotTransitionPriorRevision: undefined,
  /**
   * Snapshot transition prior visibility exposed by
   * `CLEAR_SNAPSHOT_TRANSITION`.
   */
  snapshotTransitionPriorVisibility: undefined,
  /** Snapshot transition revision exposed by `CLEAR_SNAPSHOT_TRANSITION`. */
  snapshotTransitionRevision: undefined,
  /**
   * Snapshot transition target visibility exposed by
   * `CLEAR_SNAPSHOT_TRANSITION`.
   */
  snapshotTransitionTargetVisibility: undefined,
} as const;

/**
 * Applies a model update, but only while the data page is still the one the
 * caller read. Returns the updated model, or `undefined` when another writer
 * got there first.
 */
export async function updateDataPageModelIfUnchanged(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPage: DataPage.T;
    updateModel: Partial<DataPage.T>;
  }>,
): Promise<DataPage.T | undefined> {
  const dbUpdate = options.context.parsers.fromModelUpdateToDBUpdate(
    options.updateModel,
  );
  const updatedDataPage = await updateDataPageRowIfUnchanged({
    dbClient: options.context.dbClient,
    dataPage: options.dataPage,
    dbUpdate,
  });
  return updatedDataPage === undefined
    ? undefined
    : options.context.parsers.fromDBReadToModelRead(updatedDataPage);
}

/** Deletes the previous published generation, tolerating storage failures. */
export async function deletePriorSnapshotBestEffort(
  options: Readonly<{
    dataPage: DataPage.T;
    logger: ILogger;
  }>,
): Promise<void> {
  const { dataPage, logger } = options;
  if (dataPage.visibility === "draft" || !dataPage.snapshotRevision) {
    return;
  }
  try {
    await PublicDatasetParquetStorageClient.deleteSnapshotGeneration({
      bucket: SnapshotStorageUtils.getSnapshotBucketNameFromVisibility(
        dataPage.visibility,
      ),
      dataPageId: dataPage.id,
      snapshotRevision: dataPage.snapshotRevision,
    });
  } catch (error: unknown) {
    logger.warn("Post-commit snapshot cleanup failed", {
      dataPageId: dataPage.id,
      error,
    });
  }
}

async function _deleteStagedSnapshotBestEffort(
  options: Readonly<{
    bucket: SnapshotBucketName;
    dataPageId: DataPage.Id;
    logger: ILogger;
    snapshotRevision: string;
  }>,
): Promise<boolean> {
  const { bucket, dataPageId, logger, snapshotRevision } = options;
  try {
    await PublicDatasetParquetStorageClient.deleteSnapshotGeneration({
      bucket,
      dataPageId,
      snapshotRevision,
    });
    return true;
  } catch (error: unknown) {
    logger.warn("Staged snapshot cleanup failed", {
      dataPageId,
      error,
      snapshotRevision,
    });
    return false;
  }
}

/**
 * Claims a snapshot transition on a data page, tolerating a lost response
 * whose write in fact landed.
 */
export async function createTransitionClaim(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPage: DataPage.T;
    kind: DataPage.SnapshotTransitionKind;
    targetVisibility?: PublishedVisibility;
  }>,
): Promise<DataPage.T> {
  const transitionRevision = uuid<"DataPageSnapshotTransition">();
  const claimedDataPage = await (async () => {
    try {
      return await updateDataPageModelIfUnchanged({
        ...options,
        updateModel: {
          ...(options.kind === "publish" ? {} : { visibility: "draft" }),
          snapshotTransitionKind: options.kind,
          snapshotTransitionPriorRevision: options.dataPage.snapshotRevision,
          snapshotTransitionPriorVisibility: options.dataPage.visibility,
          snapshotTransitionRevision: transitionRevision,
          snapshotTransitionTargetVisibility: options.targetVisibility,
        },
      });
    } catch (error: unknown) {
      const currentDataPage = await options.context.getDataPageById(
        options.dataPage.id,
      );
      if (
        currentDataPage?.snapshotTransitionKind !== options.kind ||
        currentDataPage.snapshotTransitionRevision !== transitionRevision
      ) {
        throw error;
      }
      return currentDataPage;
    }
  })();
  if (claimedDataPage === undefined) {
    throw new Error(
      "Dashboard changed before its snapshot transition could start.",
    );
  }
  return claimedDataPage;
}

function _assertCleanupTransition(dataPage: Readonly<DataPage.T>): void {
  assertIsDefined(dataPage.snapshotTransitionKind, {
    name: "snapshotTransitionKind",
  });
  assertIsDefined(dataPage.snapshotTransitionRevision, {
    name: "snapshotTransitionRevision",
  });
}

function _isDefiniteDeleteCardinalityError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "PGRST116"
  );
}

async function _deleteDataPageAfterCleanup(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPageId: DataPage.Id;
  }>,
): Promise<void> {
  // Storage checks access against the page row, so clear its pictures first.
  await DataPagePictureClient.deleteAll({ dataPageId: options.dataPageId });
  const deletedDataPageId = await (async (): Promise<string | undefined> => {
    try {
      const { data } = await options.context.dbClient
        .from("data_pages")
        .delete()
        .eq("id", options.dataPageId)
        .select("id")
        .single()
        .throwOnError();
      return data.id;
    } catch (error) {
      if (_isDefiniteDeleteCardinalityError(error)) {
        throw error;
      }
      const remainingDataPage = await options.context.getDataPageById(
        options.dataPageId,
      );
      if (remainingDataPage === undefined) {
        return undefined;
      }
      throw error;
    }
  })();
  if (deletedDataPageId === undefined) {
    return;
  }
  if (deletedDataPageId !== options.dataPageId) {
    throw new Error("Dashboard delete returned an unexpected row.");
  }
}

async function _finalizeCleanupToDraft(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPage: DataPage.T;
  }>,
): Promise<DataPage.T> {
  const updatedDataPage = await updateDataPageModelIfUnchanged({
    ...options,
    updateModel: {
      visibility: "draft",
      snapshotRevision: undefined,
      ...CLEAR_SNAPSHOT_TRANSITION,
    },
  });
  if (updatedDataPage === undefined) {
    throw new Error("Dashboard changed before snapshot cleanup could finish.");
  }
  return updatedDataPage;
}

/**
 * Empties every snapshot bucket for a data page, then either clears its
 * pictures and deletes the row or returns it to draft.
 */
export async function finishCleanupTransition(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPage: DataPage.T;
  }>,
): Promise<DataPage.T | undefined> {
  _assertCleanupTransition(options.dataPage);
  const dataPageId = options.dataPage.id;
  const cleanupKind = options.dataPage.snapshotTransitionKind;
  const cleanupRevision = options.dataPage.snapshotTransitionRevision;
  let cleanupDataPage = options.dataPage;
  await DataPageSnapshotTransition.clearAllSnapshotBuckets({
    assertCanDelete: async () => {
      const validatedDataPage = await updateDataPageModelIfUnchanged({
        ...options,
        dataPage: cleanupDataPage,
        updateModel: { snapshotTransitionRevision: cleanupRevision },
      });
      if (validatedDataPage === undefined) {
        throw new Error("Dashboard snapshot cleanup transition changed.");
      }
      cleanupDataPage = validatedDataPage;
    },
    dataPageId,
    deleteDatasetsForDataPage:
      PublicDatasetParquetStorageClient.deleteDatasetsForDataPage,
  });
  if (cleanupKind === "delete") {
    await _deleteDataPageAfterCleanup({
      context: options.context,
      dataPageId,
    });
    return undefined;
  }
  return _finalizeCleanupToDraft({
    context: options.context,
    dataPage: cleanupDataPage,
  });
}

async function _fencePublishTransitionForAbort(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPage: DataPage.T;
  }>,
): Promise<DataPage.T> {
  if (options.dataPage.snapshotTransitionKind === "abort_publish") {
    return options.dataPage;
  }
  if (options.dataPage.snapshotTransitionKind !== "publish") {
    throw new Error("Dashboard is not aborting a publish transition.");
  }
  try {
    const fencedDataPage = await updateDataPageModelIfUnchanged({
      ...options,
      updateModel: { snapshotTransitionKind: "abort_publish" },
    });
    if (fencedDataPage === undefined) {
      throw new Error("Dashboard snapshot transition changed.");
    }
    return fencedDataPage;
  } catch (error: unknown) {
    const currentDataPage = await options.context.getDataPageById(
      options.dataPage.id,
    );
    if (
      currentDataPage?.snapshotTransitionKind !== "abort_publish" ||
      currentDataPage.snapshotTransitionRevision !==
        options.dataPage.snapshotTransitionRevision
    ) {
      throw error;
    }
    return currentDataPage;
  }
}

/** Rolls back a claimed publish, deleting whatever it staged. */
export async function abortPublishTransition(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPage: DataPage.T;
    logger: ILogger;
  }>,
): Promise<DataPage.T> {
  const abortingDataPage = await _fencePublishTransitionForAbort(options);
  assertIsDefined(abortingDataPage.snapshotTransitionRevision, {
    name: "snapshotTransitionRevision",
  });
  assertIsDefined(abortingDataPage.snapshotTransitionTargetVisibility, {
    name: "snapshotTransitionTargetVisibility",
  });
  if (abortingDataPage.snapshotTransitionTargetVisibility === "draft") {
    throw new Error("A publish transition cannot target draft.");
  }
  const didDelete = await _deleteStagedSnapshotBestEffort({
    bucket: SnapshotStorageUtils.getSnapshotBucketNameFromVisibility(
      abortingDataPage.snapshotTransitionTargetVisibility,
    ),
    dataPageId: abortingDataPage.id,
    logger: options.logger,
    snapshotRevision: abortingDataPage.snapshotTransitionRevision,
  });
  if (!didDelete) {
    throw new Error("Staged snapshot cleanup failed.");
  }
  const clearedDataPage = await updateDataPageModelIfUnchanged({
    ...options,
    dataPage: abortingDataPage,
    updateModel: { ...CLEAR_SNAPSHOT_TRANSITION },
  });
  if (clearedDataPage === undefined) {
    throw new Error("Dashboard snapshot transition changed.");
  }
  return clearedDataPage;
}

/** Finishes whatever snapshot transition an interrupted run left behind. */
export async function recoverTransition(
  options: Readonly<{
    context: DataPageMutationContext;
    dataPage: DataPage.T;
    logger: ILogger;
  }>,
): Promise<DataPage.T | undefined> {
  if (options.dataPage.snapshotTransitionKind === undefined) {
    return options.dataPage;
  }
  if (
    options.dataPage.snapshotTransitionKind === "publish" ||
    options.dataPage.snapshotTransitionKind === "abort_publish"
  ) {
    return await abortPublishTransition(options);
  }
  return await finishCleanupTransition(options);
}
