import { match } from "ts-pattern";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { Logger } from "@/utils/Logger";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

/** How long editing pauses before the page is saved. */
const SAVE_DELAY_MS = 1000;

/** Quick at first, for a hiccup. Then rarely, for a train without a signal. */
const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000] as const;

/** How far the open page is stored. The page bar shows it. */
export type DataPageSavingState = {
  /**
   * `saving` from the first change on, until it is stored. `unsaved` after a
   * failure, while it tries again. `stale` is final: a newer version exists.
   */
  status: "saved" | "saving" | "unsaved" | "stale" | "refused";

  /** The last revision this editor saved or loaded. */
  revision: number;

  /** The author of the revision that stopped this editor, when known. */
  conflictingAuthorId?: User.Id;
};

/** Stores one open page as it changes. */
export type DataPageSaver = {
  getSnapshot: () => DataPageSavingState;
  subscribe: (listener: () => void) => () => void;

  /** Says that the page changed, so that it is saved shortly after. */
  markChanged: () => void;
  dispose: () => void;
  resume: () => void;

  /** Nothing is saved by itself until every returned function was called. */
  holdSaves: () => () => void;

  /**
   * Whether a waiting change could still be handed over while the tab closes.
   */
  canSaveWhileClosing: () => boolean;

  /**
   * Whether this edit was handed over. A cancelable beforeunload keeps it
   * pending for a normal save until pagehide confirms the tab is leaving.
   */
  saveWhileClosing: (event?: "beforeunload" | "pagehide") => boolean;

  /** Saves now if anything waits. Resolves when that is stored or refused. */
  saveNow: () => Promise<SaveDataPageResult>;
};

type PageSnapshot = {
  document: DataPageDocument.T;
  pageType: DataPageType;
};

type SaverOptions = {
  store: DataPageStore;
  revision: number;
  getPage: () => PageSnapshot;
};

type SaverState = Pick<SaverOptions, "store" | "getPage"> & {
  listeners: Set<() => void>;
  snapshot: DataPageSavingState;
  hasChanges: boolean;
  running:
    | { generation: number; result: Promise<SaveDataPageResult> }
    | undefined;
  timeoutId: ReturnType<typeof setTimeout> | undefined;
  disposed: boolean;
  finalRead:
    | { generation: number; page: PageSnapshot | undefined }
    | undefined;
  generation: number;
  handedOverGeneration: number | undefined;
  failures: number;
  holds: number;
};

function _readPage(state: SaverState): PageSnapshot | undefined {
  try {
    return state.getPage();
  } catch (error) {
    Logger.error(error, { devMsg: "A page could not be read from the editor" });
    return undefined;
  }
}

async function _trySave(state: SaverState): Promise<SaveDataPageResult> {
  const { finalRead, store } = state;
  const { revision } = state.snapshot;
  const page =
    finalRead?.generation === state.generation
      ? finalRead.page
      : _readPage(state);
  if (page === undefined) {
    return { status: "failed" };
  }
  const { document, pageType } = page;
  try {
    const problems = DataPageDocument.getStorageProblems(document);
    if (problems.length > 0) {
      Logger.error("A page was not saved because it would not read back", {
        problems,
      });
      return { status: "failed" };
    }
    return await store.save(document, revision, pageType);
  } catch (error) {
    Logger.error("A page could not be saved", { error });
    return { status: "failed" };
  }
}

function _setSnapshot(options: {
  state: SaverState;
  changes: Partial<DataPageSavingState>;
}): void {
  const { state, changes } = options;
  state.snapshot = { ...state.snapshot, ...changes };
  state.listeners.forEach((listener) => {
    listener();
  });
}

function _saveAfter(options: { state: SaverState; delay: number }): void {
  const { state, delay } = options;
  clearTimeout(state.timeoutId);
  if (state.holds > 0 || state.disposed) {
    return;
  }
  state.timeoutId = setTimeout(() => {
    const generation = state.generation;
    if (state.running) {
      void state.running.result.then(() => {
        if (
          generation === state.generation &&
          !state.disposed &&
          state.holds === 0
        ) {
          void _saveNow(state);
        }
      });
    } else {
      void _saveNow(state);
    }
  }, delay);
}

/** Runs one save and records what came of it. */
async function _saveOnce(state: SaverState): Promise<SaveDataPageResult> {
  const { generation } = state;
  state.hasChanges = false;
  _setSnapshot({ state, changes: { status: "saving" } });
  const result = await _trySave(state);
  state.running = undefined;
  match(result)
    .with({ status: "saved" }, ({ revision }) => {
      // Something may have changed while the save was on its way.
      state.failures = 0;
      if (revision > state.snapshot.revision) {
        state.handedOverGeneration = undefined;
      }
      const status = state.hasChanges ? "saving" : "saved";
      _setSnapshot({ state, changes: { status, revision } });
    })
    .with({ status: "stale" }, ({ updatedBy }) => {
      _setSnapshot({
        state,
        changes: { status: "stale", conflictingAuthorId: updatedBy },
      });
    })
    .with({ status: "refused" }, () => {
      clearTimeout(state.timeoutId);
      state.hasChanges = false;
      _setSnapshot({ state, changes: { status: "refused" } });
    })
    .with({ status: "failed" }, () => {
      state.hasChanges = true;
      const delay =
        RETRY_DELAYS_MS[Math.min(state.failures, RETRY_DELAYS_MS.length - 1)]!;
      state.failures += 1;
      _setSnapshot({ state, changes: { status: "unsaved" } });
      // A newer edit already has its own deadline or is waiting on this save.
      if (state.generation === generation) {
        _saveAfter({ state, delay });
      }
    })
    .exhaustive();
  return result;
}

async function _saveNow(state: SaverState): Promise<SaveDataPageResult> {
  if (state.running) {
    const { generation, result } = state.running;
    const outcome = await result;
    // A failure also leaves changes pending. Only a newer edit needs a flush.
    return generation === state.generation ? outcome : _saveNow(state);
  }
  const { status, revision } = state.snapshot;
  if (status === "refused") {
    return { status };
  }
  if (status === "stale") {
    return { status: "stale", updatedBy: state.snapshot.conflictingAuthorId };
  }
  if (!state.hasChanges) {
    return { status: "saved", revision };
  }
  clearTimeout(state.timeoutId);
  state.running = { generation: state.generation, result: _saveOnce(state) };
  return state.running.result;
}

function _markChanged(state: SaverState): void {
  if (
    state.snapshot.status === "stale" ||
    state.snapshot.status === "refused"
  ) {
    return;
  }
  state.hasChanges = true;
  state.generation += 1;
  if (state.snapshot.status === "saved") {
    _setSnapshot({ state, changes: { status: "saving" } });
  }
  _saveAfter({ state, delay: SAVE_DELAY_MS });
}

/** Nothing is saved by itself until the returned function is called. */
function _holdSaves(state: SaverState): () => void {
  state.holds += 1;
  clearTimeout(state.timeoutId);
  let isHeld = true;
  return () => {
    if (!isHeld) {
      return;
    }
    isHeld = false;
    state.holds -= 1;
    if (state.holds === 0 && state.hasChanges && !state.disposed) {
      _saveAfter({ state, delay: SAVE_DELAY_MS });
    }
  };
}

function _canSaveWhileClosing(state: SaverState): boolean {
  // A queued edit may already have advanced the stored revision. A different
  // edit must wait for an ordinary save to confirm its starting revision.
  if (
    state.handedOverGeneration !== undefined &&
    state.handedOverGeneration !== state.generation
  ) {
    return false;
  }
  return (
    state.hasChanges &&
    state.running === undefined &&
    state.failures === 0 &&
    state.snapshot.status !== "stale" &&
    state.snapshot.status !== "refused" &&
    state.store.saveWhileClosing !== undefined
  );
}

function _queueClosingSave(state: SaverState): boolean {
  if (!_canSaveWhileClosing(state)) {
    return false;
  }
  if (state.handedOverGeneration === state.generation) {
    return true;
  }
  try {
    const { document, pageType } = state.getPage();
    if (DataPageDocument.getStorageProblems(document).length > 0) {
      return false;
    }
    const { revision } = state.snapshot;
    if (state.store.saveWhileClosing?.(document, revision, pageType) !== true) {
      return false;
    }
  } catch (error) {
    Logger.error(error, {
      devMsg: "A page could not be handed over while its tab closed",
    });
    return false;
  }
  state.handedOverGeneration = state.generation;
  return true;
}

function _createSaverState(options: Readonly<SaverOptions>): SaverState {
  const { store, revision, getPage } = options;
  return {
    store,
    getPage,
    listeners: new Set(),
    snapshot: { status: "saved", revision },
    hasChanges: false,
    running: undefined,
    timeoutId: undefined,
    disposed: false,
    finalRead: undefined,
    generation: 0,
    handedOverGeneration: undefined,
    failures: 0,
    holds: 0,
  };
}

function _resumeSaver(state: SaverState): void {
  state.disposed = false;
  state.finalRead = undefined;
  state.failures = 0;
  if (state.hasChanges && state.snapshot.status !== "stale") {
    _saveAfter({ state, delay: RETRY_DELAYS_MS[0] });
  }
}

function _disposeSaver(state: SaverState): void {
  clearTimeout(state.timeoutId);
  if (state.running && state.hasChanges && !state.disposed) {
    // The view can disappear before the earlier save returns its revision.
    // Keep even a failed read so we never fall back to a detached editor.
    state.finalRead = {
      generation: state.generation,
      page: _readPage(state),
    };
  }
  state.disposed = true;
}

function _saveWhileClosing(
  options: Readonly<{
    state: SaverState;
    event: NonNullable<Parameters<DataPageSaver["saveWhileClosing"]>[0]>;
  }>,
): boolean {
  const { state, event } = options;
  const handedOver = _queueClosingSave(state);
  if (handedOver && event === "pagehide") {
    state.hasChanges = false;
    clearTimeout(state.timeoutId);
  }
  return handedOver;
}

/**
 * Decides when an open page is stored: shortly after the last change, one save
 * at a time, and again after a failure. `useDataPageSaving` connects it to the
 * editor.
 */
export function createDataPageSaver(
  options: Readonly<SaverOptions>,
): DataPageSaver {
  const state = _createSaverState(options);
  return {
    getSnapshot: () => {
      return state.snapshot;
    },
    subscribe: (listener) => {
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    resume: () => {
      _resumeSaver(state);
    },
    dispose: () => {
      _disposeSaver(state);
    },
    markChanged: () => {
      _markChanged(state);
    },
    holdSaves: () => {
      return _holdSaves(state);
    },
    canSaveWhileClosing: () => {
      return _canSaveWhileClosing(state);
    },
    saveWhileClosing: (event = "pagehide") => {
      return _saveWhileClosing({ state, event });
    },
    saveNow: () => {
      return _saveNow(state);
    },
  };
}
