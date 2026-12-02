import { t } from "@lingui/core/macro";
import { LocalChatModel } from "$/models/chat/LocalChatModel/LocalChatModel";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import { createLocalModelRuntime } from "@/stores/OfflineChatEngineStore/createLocalModelRuntime/createLocalModelRuntime";
import type { OfflineChatEngine } from "$/types/offlineChat.types";
import type {
  LocalLlm,
  LocalLlmCompletion,
} from "@/lib/agent/localModels/LocalLlm";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type {
  LocalModelRequest,
  LocalModelRuntime,
} from "@/stores/OfflineChatEngineStore/createLocalModelRuntime/createLocalModelRuntime";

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

type Listener = (status: OfflineChatEngineStatus) => void;

function _getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : t`The offline models could not be loaded.`;
}

type OfflineChatEngineStoreApi = LocalLlm & {
  /** Subscribes to status changes and immediately emits the current status. */
  subscribe: (listener: Listener) => () => void;
  /** Returns the current status. */
  getStatus: () => OfflineChatEngineStatus;
  /** Runs one completion, loading the request's model first if needed. */
  complete: (
    request: Readonly<LocalModelRequest>,
  ) => Promise<LocalLlmCompletion>;
  /**
   * Downloads every model in the offline bundle, in turn, as one job in
   * {@link JobProgressStore}, and marks each one downloaded. Afterwards no
   * model stays resident, so a user who never chats offline gets their GPU
   * memory back; the first offline question loads the answer model from
   * the browser cache.
   */
  downloadBundle: () => Promise<void>;
  /** Deletes every bundle model from the browser cache and its marker. */
  deleteBundle: () => Promise<void>;
  /**
   * An {@link OfflineChatEngine} bound to the bundle's answer model, for the
   * multi-pass offline chat pipeline outside the Data Explorer.
   */
  ensureEngine: () => Promise<OfflineChatEngine>;
  /**
   * Frees the resident model and drops the runtime, so the next request
   * builds a new one (Playwright relies on this to pick up a new mock
   * script). Closes any load job it interrupts.
   */
  unload: () => Promise<void>;
};

type StoreState = {
  status: OfflineChatEngineStatus;
  listeners: Set<Listener>;
  runtime: LocalModelRuntime | undefined;
  residentModelId: string | undefined;
  queue: Promise<unknown>;
  jobId: JobId | undefined;
};

function _setStatus(state: StoreState, status: OfflineChatEngineStatus): void {
  state.status = status;
  state.listeners.forEach((listener) => {
    listener(status);
  });
}

function _finishJob(state: StoreState): void {
  if (state.jobId !== undefined) {
    JobProgressStore.finishJob(state.jobId);
    state.jobId = undefined;
  }
}

function _startJob(state: StoreState, label: string): void {
  _finishJob(state);
  state.jobId = JobProgressStore.startJob(label, {
    detail: t`Keep this tab open until it finishes.`,
  });
}

function _reportJobProgress(state: StoreState, progress: number): void {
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

function _failJob(state: StoreState, error: unknown): void {
  const message = _getErrorMessage(error);
  if (state.jobId !== undefined) {
    JobProgressStore.failJob(state.jobId, message);
    state.jobId = undefined;
  }
  _setStatus(state, { kind: "error", message });
}

function _getRuntime(state: StoreState): LocalModelRuntime {
  state.runtime ??= createLocalModelRuntime();
  return state.runtime;
}

function _enqueue<T>(state: StoreState, task: () => Promise<T>): Promise<T> {
  const run = state.queue.then(task);
  state.queue = run.catch(() => {
    // A failed task must not block the next one.
  });
  return run;
}

async function _loadModel(
  state: StoreState,
  modelId: string,
  onProgress: (progress: number) => void,
): Promise<void> {
  state.residentModelId = undefined;
  await _getRuntime(state).load(modelId, onProgress);
  state.residentModelId = modelId;
}

async function _unloadResident(state: StoreState): Promise<void> {
  if (state.runtime && state.residentModelId !== undefined) {
    await state.runtime.unload();
  }
  state.residentModelId = undefined;
}

async function _ensureResident(
  state: StoreState,
  modelId: string,
): Promise<void> {
  if (state.residentModelId === modelId) {
    return;
  }
  _startJob(state, t`Preparing offline models`);
  try {
    await _loadModel(state, modelId, (progress) => {
      _reportJobProgress(state, progress);
    });
    _finishJob(state);
  } catch (error) {
    _failJob(state, error);
    throw error;
  }
}

async function _downloadModels(
  state: StoreState,
  modelIds: readonly LocalChatModel.Id[],
): Promise<void> {
  const sizesMb = modelIds.map((modelId) => {
    return LocalChatModel.Catalog.find(modelId).approxDownloadMb;
  });
  const totalMb = sizesMb.reduce((sum, sizeMb) => {
    return sum + sizeMb;
  }, 0);
  // Models download one after another: there is one engine, and loading
  // a model is what downloads it.
  await modelIds.reduce(async (previous, modelId, index) => {
    await previous;
    const doneMb = sizesMb.slice(0, index).reduce((sum, sizeMb) => {
      return sum + sizeMb;
    }, 0);
    const sizeMb = sizesMb[index] ?? 0;
    await _loadModel(state, modelId, (progress) => {
      const overall = (doneMb + progress * sizeMb) / totalMb;
      _setStatus(state, { kind: "downloading", progress: overall });
      _reportJobProgress(state, overall);
    });
    LocalChatModelStore.markDownloaded(modelId);
  }, Promise.resolve());
}

function _runDownloadBundle(state: StoreState): Promise<void> {
  return _enqueue(state, async () => {
    const modelIds = LocalChatModel.getModelIdsFromBundle(
      LocalChatModel.OFFLINE_BUNDLE,
    );
    _startJob(state, t`Downloading offline models`);
    _setStatus(state, { kind: "downloading", progress: 0 });
    try {
      await _downloadModels(state, modelIds);
      await _unloadResident(state);
      _finishJob(state);
      _setStatus(state, { kind: "idle" });
    } catch (error) {
      await _unloadResident(state);
      _failJob(state, error);
      throw error;
    }
  });
}

function _runDeleteBundle(state: StoreState): Promise<void> {
  return _enqueue(state, async () => {
    _setStatus(state, { kind: "removing" });
    try {
      await _unloadResident(state);
      const modelIds = LocalChatModel.getModelIdsFromBundle(
        LocalChatModel.OFFLINE_BUNDLE,
      );
      await Promise.all(
        modelIds.map(async (modelId) => {
          await _getRuntime(state).deleteFromCache(modelId);
          LocalChatModelStore.clearDownloaded(modelId);
        }),
      );
    } finally {
      _setStatus(state, { kind: "idle" });
    }
  });
}

async function _runUnload(state: StoreState): Promise<void> {
  const runtime = state.runtime;
  state.runtime = undefined;
  state.residentModelId = undefined;
  state.queue = Promise.resolve();
  if (runtime) {
    await runtime.unload();
  }
  _finishJob(state);
  _setStatus(state, { kind: "idle" });
}

function _createOfflineEngineHandle(options: {
  state: StoreState;
  complete: OfflineChatEngineStoreApi["complete"];
  unload: () => Promise<void>;
}): OfflineChatEngine {
  const { state, complete, unload } = options;
  const modelId = LocalChatModel.OFFLINE_BUNDLE.answer;
  return {
    preload: () => {
      return _enqueue(state, () => {
        return _ensureResident(state, modelId);
      });
    },
    complete: async (request) => {
      const completion = await complete({ ...request, modelId });
      return completion.text;
    },
    unload,
  };
}

function _createOfflineChatEngineStore(): OfflineChatEngineStoreApi {
  const state: StoreState = {
    status: { kind: "idle" },
    listeners: new Set<Listener>(),
    runtime: undefined,
    residentModelId: undefined,
    queue: Promise.resolve(),
    jobId: undefined,
  };

  const complete = (
    request: Readonly<LocalModelRequest>,
  ): Promise<LocalLlmCompletion> => {
    return _enqueue(state, async () => {
      await _ensureResident(state, request.modelId);
      return _getRuntime(state).complete(request);
    });
  };

  const unload = (): Promise<void> => {
    return _runUnload(state);
  };

  return {
    subscribe: (listener) => {
      state.listeners.add(listener);
      listener(state.status);
      return () => {
        state.listeners.delete(listener);
      };
    },
    getStatus: () => {
      return state.status;
    },
    complete,
    downloadBundle: () => {
      return _runDownloadBundle(state);
    },
    deleteBundle: () => {
      return _runDeleteBundle(state);
    },
    ensureEngine: async () => {
      return _createOfflineEngineHandle({ state, complete, unload });
    },
    unload,
  };
}

/**
 * Owns the browser's one in-browser model engine and the offline bundle's
 * lifecycle. It is the `LocalLlm` the offline data agent runs on: each
 * request names its model, and the store swaps the resident model when it
 * differs, so at most one model holds GPU memory at a time. Requests run
 * one at a time because there is one GPU.
 */
export const OfflineChatEngineStore: OfflineChatEngineStoreApi =
  _createOfflineChatEngineStore();

declare global {
  interface Window {
    /**
     * Playwright: drop the runtime so the next turn picks up an updated mock
     * script.
     */
    __resetOfflineChatEngine?: () => Promise<void>;
  }
}

if (
  typeof window !== "undefined" &&
  import.meta.env.VITE_OFFLINE_CHAT_MOCK === "true"
) {
  window.__resetOfflineChatEngine = async () => {
    await OfflineChatEngineStore.unload();
  };
}
