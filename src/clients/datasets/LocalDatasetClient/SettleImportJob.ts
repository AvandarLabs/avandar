import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { getXlsxImportErrorCopy } from "@/clients/datasets/getXlsxImportErrorCopy";
import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager/ImportJobsManager";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { Logger } from "@/utils/Logger";
import {
  notifyError,
  notifySuccess,
  notifyWarning,
} from "@/utils/notifications/notify";
import { LocalDatasetSourceCache } from "./LocalDatasetSourceCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

function _notifyTranscodeSuccess({
  displayName,
  changedCount,
}: {
  displayName: string;
  changedCount: number;
}): void {
  notifySuccess({
    title: i18n._(msg`Dataset ready`),
    message: i18n._(
      msg`"${displayName}" finished processing and is ready to use.`,
    ),
  });
  if (changedCount <= 0) {
    return;
  }
  notifyWarning({
    title: i18n._(msg`Column types updated`),
    message:
      changedCount === 1
        ? i18n._(
            msg`Detected column types for 1 column in "${displayName}" differed from the import preview and have been overwritten with the actual values.`,
          )
        : i18n._(
            msg`Detected column types for ${changedCount} columns in "${displayName}" differed from the import preview and have been overwritten with the actual values.`,
          ),
  });
}

async function _persistFailure({
  datasetId,
  owner,
  message,
}: {
  datasetId: Dataset.Id;
  owner?: string;
  message: string;
}): Promise<boolean> {
  const update = { parseStatus: "failed" as const, parseFailedReason: message };
  try {
    const updated = owner
      ? await LocalDatasetSourceCache.updateOwnedWorkbook({
          datasetId,
          owner,
          update,
        })
      : await AvaDexie.DB.LocalDataset.update(datasetId, update);
    if (!updated) {
      return false;
    }
  } catch {
    // Preserve the original error and settle waiters even if persistence fails.
    if (owner) {
      try {
        const row = await AvaDexie.DB.LocalDataset.get(datasetId);
        if (!row || row.importOwner !== owner) {
          return false;
        }
      } catch {
        // The in-memory generation still needs to settle.
      }
    }
  }
  return true;
}

type OnTranscodeFailureOptions = {
  datasetId: Dataset.Id;
  displayName: string;
  error: unknown;
  generation: number;
  owner?: string;
  isShownByCaller?: boolean;
};

function _isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException || error instanceof Error) &&
    error.name === "AbortError"
  );
}

function _clearSettledJobLater({
  datasetId,
  generation,
}: {
  datasetId: Dataset.Id;
  generation: number;
}): void {
  setTimeout(() => {
    ImportJobsManager.clearJob(datasetId, generation);
  }, 2000);
}

/** Persists failure and settles only the corresponding import job. */
async function recordTranscodeFailure({
  datasetId,
  displayName,
  error,
  generation,
  owner,
  isShownByCaller = false,
}: OnTranscodeFailureOptions): Promise<void> {
  if (ImportJobsManager.getJob(datasetId)?.generation !== generation) {
    return;
  }
  // Only a workbook job has an owner. A CSV job shows its own error text.
  const workbookMessage = owner
    ? getXlsxImportErrorCopy({ error, i18n }).message
    : undefined;
  const message =
    workbookMessage ?? (error instanceof Error ? error.message : String(error));
  if (!(await _persistFailure({ datasetId, owner, message }))) {
    ImportJobsManager.clearJob(datasetId, generation);
    return;
  }
  if (ImportJobsManager.getJob(datasetId)?.generation !== generation) {
    return;
  }
  ImportJobsManager.markFailed(datasetId, message, generation);
  if (!_isAbortError(error)) {
    if (workbookMessage) {
      if (!isShownByCaller) {
        Logger.error(error, { devMsg: "Could not import workbook" });
        notifyError({
          title: i18n._(msg`Could not import "${displayName}"`),
          message: workbookMessage,
        });
      }
    } else {
      notifyError({
        title: i18n._(msg`Dataset failed to process`),
        message: i18n._(msg`"${displayName}" could not be parsed.`),
        detail: message,
      });
    }
  }
  _clearSettledJobLater({ datasetId, generation });
}

/** Settles the completed job and schedules its generation-scoped cleanup. */
function finishSuccessfulJob({
  datasetId,
  generation,
  displayName,
  changedCount,
}: {
  datasetId: Dataset.Id;
  generation: number;
  displayName: string;
  changedCount: number;
}): void {
  ImportJobsManager.markSucceeded(datasetId, generation);
  _notifyTranscodeSuccess({ displayName, changedCount });
  _clearSettledJobLater({ datasetId, generation });
}

/**
 * Settles a background workbook import job after success or failure.
 *
 * Called only by `runBackgroundParquetTranscoding`.
 */
export const SettleImportJob = {
  /** Persists failure and settles only the corresponding import job. */
  recordTranscodeFailure,

  /** Settles the completed job and schedules its generation-scoped cleanup. */
  finishSuccessfulJob,
};
