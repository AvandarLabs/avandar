import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { Logger } from "@/utils/Logger";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureRefusal } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";

/** Drives the preview or error that the picture controls display for a file. */
export type PictureUpload =
  | { status: "working"; previewAddress: string }
  | { status: "refused"; reason: PictureRefusal }
  | { status: "failed" };
/** Gives an upload callback the stored picture ID and its dimensions. */
export type StoredPicture = { fileId: string; width: number; height: number };
type UploadKey = string | symbol;
type StartOptions = {
  key: UploadKey;
  file: Blob;
  dataPageId: DataPage.Id;
  expectedAccountId?: User.Id;
  onStored: (picture: StoredPicture) => void;
};
/** Queues editor uploads and lets the leave guard track pending work. */
export type PictureUploads = {
  /**
   * Counts files while the editor checks them, until the returned release is
   * called.
   */
  beginPreparation: (fileCount: number) => () => void;
  start: (options: StartOptions) => void;
  tryAgain: (key: UploadKey) => void;
  discard: (key: UploadKey, onStored?: StartOptions["onStored"]) => void;
  get: (key: UploadKey) => PictureUpload | undefined;
  subscribe: (listener: () => void) => () => void;
  getWorkingCount: () => number;
  waitUntilIdle: () => Promise<void>;
  destroy: () => void;
};
type Entry = {
  options: StartOptions;
  account: Promise<User.Id | undefined>;
  state: PictureUpload;
};

type UploadQueue = {
  entries: Map<UploadKey, Entry>;
  listeners: Set<() => void>;
  idleListeners: Set<() => void>;
  preparing: Map<symbol, number>;
  chain: Promise<void>;
  destroyed: boolean;
};

function _getWorkingCount(queue: UploadQueue): number {
  const queued = [...queue.entries.values()].filter(({ state }) => {
    return state.status === "working";
  }).length;
  return [...queue.preparing.values()].reduce((count, files) => {
    return count + files;
  }, queued);
}

function _notify(queue: UploadQueue): void {
  queue.listeners.forEach((listener) => {
    listener();
  });
  if (_getWorkingCount(queue) === 0) {
    queue.idleListeners.forEach((resolve) => {
      resolve();
    });
    queue.idleListeners.clear();
  }
}

function _revokePreview(entry: Entry): void {
  if (entry.state.status === "working") {
    URL.revokeObjectURL(entry.state.previewAddress);
  }
}

function _isCurrentEntry({
  queue,
  entry,
}: {
  queue: UploadQueue;
  entry: Entry;
}): boolean {
  return !queue.destroyed && queue.entries.get(entry.options.key) === entry;
}

function _applyUploadResult(options: {
  queue: UploadQueue;
  entry: Entry;
  result: Awaited<ReturnType<typeof DataPagePictureClient.upload>>;
}): void {
  const { queue, entry, result } = options;
  _revokePreview(entry);
  if (result.status !== "stored") {
    entry.state = result;
    return;
  }
  queue.entries.delete(entry.options.key);
  const { fileId, width, height } = result;
  try {
    entry.options.onStored({ fileId, width, height });
  } catch (error) {
    Logger.error(error, { devMsg: "A stored picture could not be applied" });
  }
}

async function _uploadEntry(options: {
  queue: UploadQueue;
  entry: Entry;
}): Promise<void> {
  const { queue, entry } = options;
  if (!_isCurrentEntry(options)) {
    return;
  }
  try {
    const accountId = await entry.account;
    if (!_isCurrentEntry(options)) {
      return;
    }
    if (accountId === undefined) {
      throw new Error("No signed-in account");
    }
    const result = await DataPagePictureClient.upload({
      dataPageId: entry.options.dataPageId,
      file: entry.options.file,
      expectedAccountId: accountId,
    });
    if (_isCurrentEntry(options)) {
      _applyUploadResult({ queue, entry, result });
    }
  } catch (error) {
    if (_isCurrentEntry(options)) {
      Logger.error(error, { devMsg: "A picture could not be uploaded" });
      _revokePreview(entry);
      entry.state = { status: "failed" };
    }
  } finally {
    _notify(queue);
  }
}

function _enqueue(options: { queue: UploadQueue; entry: Entry }): void {
  const { queue } = options;
  queue.chain = queue.chain.then(() => {
    return _uploadEntry(options);
  });
}

function _beginPreparation(options: {
  queue: UploadQueue;
  fileCount: number;
}): () => void {
  const { queue, fileCount } = options;
  if (queue.destroyed || fileCount <= 0) {
    return () => {};
  }
  const key = Symbol();
  queue.preparing.set(key, fileCount);
  _notify(queue);
  return () => {
    if (queue.preparing.delete(key)) {
      _notify(queue);
    }
  };
}

function _start(options: { queue: UploadQueue; upload: StartOptions }): void {
  const { queue, upload } = options;
  if (queue.destroyed) {
    return;
  }
  const previous = queue.entries.get(upload.key);
  if (previous) {
    _revokePreview(previous);
  }
  const entry: Entry = {
    options: upload,
    account:
      upload.expectedAccountId !== undefined
        ? Promise.resolve(upload.expectedAccountId)
        : AuthClient.getCurrentSession()
            .then((session) => {
              return session?.user.id as User.Id | undefined;
            })
            .catch((error: unknown) => {
              Logger.error(error, {
                devMsg: "Picture upload session lookup failed",
              });
              return undefined;
            }),
    state: {
      status: "working",
      previewAddress: URL.createObjectURL(upload.file),
    },
  };
  queue.entries.set(upload.key, entry);
  _notify(queue);
  _enqueue({ queue, entry });
}

function _tryAgain({
  queue,
  key,
}: {
  queue: UploadQueue;
  key: UploadKey;
}): void {
  const entry = queue.entries.get(key);
  if (!entry || entry.state.status === "working" || queue.destroyed) {
    return;
  }
  entry.state = {
    status: "working",
    previewAddress: URL.createObjectURL(entry.options.file),
  };
  _notify(queue);
  _enqueue({ queue, entry });
}

function _discard(options: {
  queue: UploadQueue;
  key: UploadKey;
  onStored: StartOptions["onStored"] | undefined;
}): void {
  const { queue, key, onStored } = options;
  const entry = queue.entries.get(key);
  if (
    !entry ||
    queue.destroyed ||
    (onStored !== undefined && entry.options.onStored !== onStored)
  ) {
    return;
  }
  _revokePreview(entry);
  queue.entries.delete(key);
  _notify(queue);
}

function _waitUntilIdle(queue: UploadQueue): Promise<void> {
  if (_getWorkingCount(queue) === 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    queue.idleListeners.add(resolve);
  });
}

function _destroy(queue: UploadQueue): void {
  queue.destroyed = true;
  queue.entries.forEach(_revokePreview);
  queue.entries.clear();
  queue.preparing.clear();
  _notify(queue);
  queue.listeners.clear();
}

/**
 * Queues chosen pictures for an editor and exposes their previews and outcomes.
 */
export function createPictureUploads(): PictureUploads {
  const queue: UploadQueue = {
    entries: new Map(),
    listeners: new Set(),
    idleListeners: new Set(),
    preparing: new Map(),
    chain: Promise.resolve(),
    destroyed: false,
  };
  return {
    beginPreparation: (fileCount) => {
      return _beginPreparation({ queue, fileCount });
    },
    start: (options) => {
      _start({ queue, upload: options });
    },
    tryAgain: (key) => {
      _tryAgain({ queue, key });
    },
    discard: (key, onStored) => {
      _discard({ queue, key, onStored });
    },
    get: (key) => {
      return queue.entries.get(key)?.state;
    },
    subscribe: (listener) => {
      queue.listeners.add(listener);
      return () => {
        queue.listeners.delete(listener);
      };
    },
    getWorkingCount: () => {
      return _getWorkingCount(queue);
    },
    waitUntilIdle: () => {
      return _waitUntilIdle(queue);
    },
    destroy: () => {
      _destroy(queue);
    },
  };
}
