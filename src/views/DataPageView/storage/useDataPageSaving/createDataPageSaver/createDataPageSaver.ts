import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { match } from "ts-pattern";
import { Logger } from "@/utils/Logger";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

/** How long editing pauses before the page is saved. */
const SAVE_DELAY_MS = 1000;

/** How long to wait after a failed save before trying again. */
const RETRY_DELAY_MS = 5000;

/** How far the open page is stored. The page bar shows it. */
export type DataPageSavingState = {
  /**
   * `saving` from the first change on, until it is stored. `unsaved` after a
   * failure, while it tries again. `stale` is final: a newer version exists.
   */
  status: "saved" | "saving" | "unsaved" | "stale";

  /** The last revision this editor saved or loaded. */
  revision: number;
};

/** Stores one open page as it changes. */
export type DataPageSaver = {
  getSnapshot: () => DataPageSavingState;
  subscribe: (listener: () => void) => () => void;

  /** Says that the page changed, so that it is saved shortly after. */
  markChanged: () => void;
  dispose: () => void;
  resume: () => void;

  /** Saves now if anything waits. Resolves when that is stored or refused. */
  saveNow: () => Promise<SaveDataPageResult>;
};

type SaverState = {
  store: DataPageStore;
  getDocument: () => DataPageDocument.T;
  listeners: Set<() => void>;
  snapshot: DataPageSavingState;
  hasChanges: boolean;
  running: Promise<SaveDataPageResult> | undefined;
  timeoutId: ReturnType<typeof setTimeout> | undefined;
  disposed: boolean;
  generation: number;
};

async function _trySave(options: {
  store: DataPageStore;
  getDocument: () => DataPageDocument.T;
  revision: number;
}): Promise<SaveDataPageResult> {
  const { store, getDocument, revision } = options;
  try {
    const document = getDocument();
    const problems = DataPageDocument.getStorageProblems(document);
    if (problems.length > 0) {
      Logger.error("A page was not saved because it would not read back", {
        problems,
      });
      return { status: "failed" };
    }
    return await store.save(document, revision);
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
  state.timeoutId = setTimeout(() => {
    const generation = state.generation;
    if (state.running) {
      void state.running.then(() => {
        if (generation === state.generation && !state.disposed) {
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
  state.hasChanges = false;
  _setSnapshot({ state, changes: { status: "saving" } });
  const result = await _trySave({
    store: state.store,
    getDocument: state.getDocument,
    revision: state.snapshot.revision,
  });
  state.running = undefined;
  match(result)
    .with({ status: "saved" }, ({ revision }) => {
      // Something may have changed while the save was on its way.
      const status = state.hasChanges ? "saving" : "saved";
      _setSnapshot({ state, changes: { status, revision } });
    })
    .with({ status: "stale" }, () => {
      _setSnapshot({ state, changes: { status: "stale" } });
    })
    .with({ status: "failed" }, () => {
      state.hasChanges = true;
      _setSnapshot({ state, changes: { status: "unsaved" } });
      if (!state.disposed) {
        _saveAfter({ state, delay: RETRY_DELAY_MS });
      }
    })
    .exhaustive();
  return result;
}

async function _saveNow(state: SaverState): Promise<SaveDataPageResult> {
  if (state.running) {
    await state.running;
    return _saveNow(state);
  }
  const { status, revision } = state.snapshot;
  if (status === "stale") {
    return { status: "stale" };
  }
  if (!state.hasChanges) {
    return { status: "saved", revision };
  }
  clearTimeout(state.timeoutId);
  state.running = _saveOnce(state);
  return state.running;
}

function _markChanged(state: SaverState): void {
  if (state.snapshot.status === "stale") {
    return;
  }
  state.hasChanges = true;
  state.generation += 1;
  if (state.snapshot.status === "saved") {
    _setSnapshot({ state, changes: { status: "saving" } });
  }
  _saveAfter({ state, delay: SAVE_DELAY_MS });
}

function _createSaverState(
  options: Readonly<{
    store: DataPageStore;
    revision: number;
    getDocument: () => DataPageDocument.T;
  }>,
): SaverState {
  const { store, revision, getDocument } = options;
  return {
    store,
    getDocument,
    listeners: new Set(),
    snapshot: { status: "saved", revision },
    hasChanges: false,
    running: undefined,
    timeoutId: undefined,
    disposed: false,
    generation: 0,
  };
}

/**
 * Decides when an open page is stored: shortly after the last change, one save
 * at a time, and again after a failure. `useDataPageSaving` connects it to the
 * editor.
 */
export function createDataPageSaver(
  options: Readonly<{
    store: DataPageStore;
    revision: number;
    getDocument: () => DataPageDocument.T;
  }>,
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
      state.disposed = false;
      if (state.hasChanges && state.snapshot.status !== "stale") {
        _saveAfter({ state, delay: RETRY_DELAY_MS });
      }
    },
    dispose: () => {
      state.disposed = true;
      clearTimeout(state.timeoutId);
    },
    markChanged: () => {
      _markChanged(state);
    },
    saveNow: () => {
      return _saveNow(state);
    },
  };
}
