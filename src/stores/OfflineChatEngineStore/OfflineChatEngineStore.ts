import { t } from "@lingui/core/macro";
import { LocalChatModel } from "$/models/chat/LocalChatModel/LocalChatModel";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import { createLocalModelRuntime } from "@/stores/OfflineChatEngineStore/createLocalModelRuntime/createLocalModelRuntime";
import {
  failOfflineJob,
  finishOfflineJob,
  reportOfflineJobProgress,
  setOfflineChatStatus,
  startOfflineJob,
} from "@/stores/OfflineChatEngineStore/offlineChatEngineState";
import type { OfflineChatEngine } from "$/types/offlineChat.types";
import type {
  LocalLlm,
  LocalLlmCompletion,
} from "@/lib/agent/localModels/LocalLlm";
import type {
  LocalModelRequest,
  LocalModelRuntime,
} from "@/stores/OfflineChatEngineStore/createLocalModelRuntime/createLocalModelRuntime";
import type {
  Listener,
  OfflineChatEngineStatus,
  StoreState,
} from "@/stores/OfflineChatEngineStore/offlineChatEngineState";

export type { OfflineChatEngineStatus };

type OfflineCompletionRequest = LocalModelRequest & {
  /**
   * Called with true when the request's model starts to load and with false
   * when that ends. A model already in memory never calls it.
   */
  onLoadingChange?: (isLoading: boolean) => void;
};

type OfflineChatEngineStoreApi = LocalLlm & {
  /** Subscribes to status changes and immediately emits the current status. */
  subscribe: (listener: Listener) => () => void;
  /** Returns the current status. */
  getStatus: () => OfflineChatEngineStatus;
  /** Runs one completion, loading the request's model first if needed. */
  complete: (
    request: Readonly<OfflineCompletionRequest>,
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

function _getRuntime(state: StoreState): LocalModelRuntime {
  state.runtime ??= createLocalModelRuntime();
  return state.runtime;
}

function _enqueue<T>({
  state,
  task,
}: {
  state: StoreState;
  task: () => Promise<T>;
}): Promise<T> {
  const run = state.queue.then(task);
  state.queue = run.catch(() => {
    // A failed task must not block the next one.
  });
  return run;
}

async function _loadModel({
  state,
  modelId,
  onProgress,
}: {
  state: StoreState;
  modelId: string;
  onProgress: (progress: number) => void;
}): Promise<void> {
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

async function _ensureResident({
  state,
  modelId,
  onLoadingChange,
}: {
  state: StoreState;
  modelId: string;
  onLoadingChange?: (isLoading: boolean) => void;
}): Promise<void> {
  if (state.residentModelId === modelId) {
    return;
  }
  onLoadingChange?.(true);
  startOfflineJob({ state, label: t`Preparing offline models` });
  try {
    await _loadModel({
      state,
      modelId,
      onProgress: (progress) => {
        reportOfflineJobProgress({ state, progress });
      },
    });
    finishOfflineJob(state);
  } catch (error) {
    failOfflineJob({ state, error });
    throw error;
  } finally {
    onLoadingChange?.(false);
  }
}

async function _downloadModels({
  state,
  modelIds,
}: {
  state: StoreState;
  modelIds: readonly LocalChatModel.Id[];
}): Promise<void> {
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
    await _loadModel({
      state,
      modelId,
      onProgress: (progress) => {
        const overall = (doneMb + progress * sizeMb) / totalMb;
        setOfflineChatStatus({
          state,
          status: { kind: "downloading", progress: overall },
        });
        reportOfflineJobProgress({ state, progress: overall });
      },
    });
    LocalChatModelStore.markDownloaded(modelId);
  }, Promise.resolve());
}

function _runDownloadBundle(state: StoreState): Promise<void> {
  return _enqueue({
    state,
    task: async () => {
      const modelIds = LocalChatModel.getModelIdsFromBundle(
        LocalChatModel.OFFLINE_BUNDLE,
      );
      startOfflineJob({ state, label: t`Downloading offline models` });
      setOfflineChatStatus({
        state,
        status: { kind: "downloading", progress: 0 },
      });
      try {
        await _downloadModels({ state, modelIds });
        await _unloadResident(state);
        finishOfflineJob(state);
        setOfflineChatStatus({ state, status: { kind: "idle" } });
      } catch (error) {
        await _unloadResident(state);
        failOfflineJob({ state, error });
        throw error;
      }
    },
  });
}

function _runDeleteBundle(state: StoreState): Promise<void> {
  return _enqueue({
    state,
    task: async () => {
      setOfflineChatStatus({ state, status: { kind: "removing" } });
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
        setOfflineChatStatus({ state, status: { kind: "idle" } });
      }
    },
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
  finishOfflineJob(state);
  setOfflineChatStatus({ state, status: { kind: "idle" } });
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
      return _enqueue({
        state,
        task: () => {
          return _ensureResident({ state, modelId });
        },
      });
    },
    complete: async (request) => {
      const completion = await complete({ ...request, modelId });
      return completion.text;
    },
    unload,
  };
}

function _createCompleteAction(
  state: StoreState,
): (
  request: Readonly<OfflineCompletionRequest>,
) => Promise<LocalLlmCompletion> {
  return (request) => {
    return _enqueue({
      state,
      task: async () => {
        const { onLoadingChange, ...modelRequest } = request;
        await _ensureResident({
          state,
          modelId: modelRequest.modelId,
          onLoadingChange,
        });
        return _getRuntime(state).complete(modelRequest);
      },
    });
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

  const complete = _createCompleteAction(state);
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
