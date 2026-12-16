import { t } from "@lingui/core/macro";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { LocalModelRuntime } from "@/stores/OfflineChatEngineStore/createLocalModelRuntime/createLocalModelRuntime";

/**
 * What the offline models are doing, for the offline mode control:
 * downloading the bundle (overall progress from 0 to 1), removing it, or
 * stopped after a failed download.
 */
export type OfflineChatEngineStatus =
  | { kind: "idle" }
  | { kind: "downloading"; progress: number }
  | { kind: "removing" }
  | { kind: "error"; message: string };

/** Receives each status the offline chat engine store sets. */
export type Listener = (status: OfflineChatEngineStatus) => void;

/** The mutable state one offline chat engine store keeps between actions. */
export type StoreState = {
  status: OfflineChatEngineStatus;
  listeners: Set<Listener>;
  runtime: LocalModelRuntime | undefined;
  residentModelId: string | undefined;
  queue: Promise<unknown>;
  jobId: JobId | undefined;
};

function _getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : t`The offline models could not be loaded.`;
}

/** Stores a new status and tells every listener about it. */
export function setOfflineChatStatus({
  state,
  status,
}: {
  state: StoreState;
  status: OfflineChatEngineStatus;
}): void {
  state.status = status;
  state.listeners.forEach((listener) => {
    listener(status);
  });
}

/** Finishes the store's open job in {@link JobProgressStore}, if it has one. */
export function finishOfflineJob(state: StoreState): void {
  if (state.jobId !== undefined) {
    JobProgressStore.finishJob(state.jobId);
    state.jobId = undefined;
  }
}

/** Opens a job for the store, closing any job it still has open. */
export function startOfflineJob({
  state,
  label,
}: {
  state: StoreState;
  label: string;
}): void {
  finishOfflineJob(state);
  state.jobId = JobProgressStore.startJob(label, {
    detail: t`Keep this tab open until it finishes.`,
  });
}

/** Moves the store's open job to a determinate percentage. */
export function reportOfflineJobProgress({
  state,
  progress,
}: {
  state: StoreState;
  progress: number;
}): void {
  const entry = state.jobId ? JobProgressStore.getJob(state.jobId) : undefined;
  if (state.jobId && entry && entry.status !== "error") {
    JobProgressStore.updateJob(state.jobId, {
      status: "determinate",
      label: entry.label,
      detail: entry.detail,
      current: Math.round(progress * 100),
      total: 100,
    });
  }
}

/**
 * Fails the store's open job with the error's message and sets the error
 * status.
 */
export function failOfflineJob({
  state,
  error,
}: {
  state: StoreState;
  error: unknown;
}): void {
  const message = _getErrorMessage(error);
  if (state.jobId !== undefined) {
    JobProgressStore.failJob(state.jobId, message);
    state.jobId = undefined;
  }
  setOfflineChatStatus({ state, status: { kind: "error", message } });
}
