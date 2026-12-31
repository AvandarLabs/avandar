import type { GuardOptionsRef, QuestionState } from "./useGuardUnsavedPage";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";

const LEAVE_LIMIT_MS = 2000;
type SaveResult = Awaited<ReturnType<DataPageSaving["saveNow"]>>;

/** Lets useNavigationGuard release a pending leave save on cleanup. */
export type LeaveSaveCancellation = { cancel?: () => void };

type LeaveSaveState = {
  waiting: boolean;
  saved?: SaveResult;
  wake?: () => void;
  changed: boolean;
};

async function _saveLatest(
  options: Readonly<{
    latest: GuardOptionsRef;
    mounted: QuestionState["mounted"];
    state: LeaveSaveState;
  }>,
): Promise<SaveResult> {
  const { latest, mounted, state } = options;
  let result = await latest.current.saving.saveNow();
  // A stored request can still have newer edits waiting in the saver.
  while (
    state.waiting &&
    mounted.current &&
    result.status === "saved" &&
    latest.current.saving.getSnapshot().status !== "saved"
  ) {
    result = await latest.current.saving.saveNow();
  }
  return result;
}

async function _saveWhilePicturesArrive(
  options: Readonly<{
    state: LeaveSaveState;
    latest: GuardOptionsRef;
    mounted: QuestionState["mounted"];
    shouldWait: boolean;
  }>,
): Promise<SaveResult> {
  const { state, latest, mounted, shouldWait } = options;
  state.saved = await _saveLatest({ latest, mounted, state });
  while (
    shouldWait &&
    state.waiting &&
    mounted.current &&
    state.saved.status === "saved"
  ) {
    if (state.changed) {
      state.changed = false;
      if (latest.current.saving.getSnapshot().status !== "saved") {
        state.saved = await _saveLatest({ latest, mounted, state });
        continue;
      }
    }
    if (latest.current.pictures.getWorkingCount() === 0) {
      return state.saved;
    }
    await new Promise<void>((resolve) => {
      state.wake = resolve;
    });
    state.wake = undefined;
  }
  return state.saved;
}

function _getSavedResult(
  options: Readonly<{
    latest: GuardOptionsRef;
    saved: SaveResult | undefined;
  }>,
): SaveResult | undefined {
  const { latest, saved } = options;
  return saved?.status === "saved" &&
    latest.current.saving.getSnapshot().status === "saved"
    ? saved
    : undefined;
}

/**
 * Starts the text save for useNavigationGuard and shares its deadline with
 * pending pictures and any additional saves they trigger.
 */
export async function saveBeforeLeaving(
  options: Readonly<{
    latest: GuardOptionsRef;
    mounted: QuestionState["mounted"];
    skipPictureWait?: boolean;
    cancellation: LeaveSaveCancellation;
  }>,
): Promise<SaveResult | undefined> {
  const { latest, mounted, cancellation } = options;
  const state: LeaveSaveState = { waiting: true, changed: false };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => {
      state.waiting = false;
      resolve(undefined);
    }, LEAVE_LIMIT_MS);
  });
  const shouldWait =
    !options.skipPictureWait &&
    latest.current.saving.getSnapshot().status !== "refused";
  const unsubscribe = shouldWait
    ? latest.current.pictures.subscribe(() => {
        state.changed = true;
        state.wake?.();
      })
    : () => {};
  const cancelled = new Promise<undefined>((resolve) => {
    cancellation.cancel = () => {
      resolve(undefined);
    };
  });
  const work = _saveWhilePicturesArrive({ state, latest, mounted, shouldWait });
  const result = await Promise.race([work, timeout, cancelled]);
  cancellation.cancel = undefined;
  state.waiting = false;
  unsubscribe();
  state.wake?.();
  clearTimeout(timer);
  return result ?? _getSavedResult({ latest, saved: state.saved });
}
