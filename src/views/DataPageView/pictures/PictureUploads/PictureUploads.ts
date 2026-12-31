import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { Logger } from "@/utils/Logger";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureRefusal } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";

export type PictureUpload =
  | { status: "working"; previewAddress: string }
  | { status: "refused"; reason: PictureRefusal }
  | { status: "failed" };
export type StoredPicture = { fileId: string; width: number; height: number };
type StartOptions = {
  key: string;
  file: Blob;
  dataPageId: DataPage.Id;
  expectedAccountId?: User.Id;
  onStored: (picture: StoredPicture) => void;
};
export type PictureUploads = {
  /**
   * Counts files while the editor checks them, until the returned release is
   * called.
   */
  beginPreparation: (fileCount: number) => () => void;
  start: (options: StartOptions) => void;
  tryAgain: (key: string) => void;
  discard: (key: string, onStored?: StartOptions["onStored"]) => void;
  get: (key: string) => PictureUpload | undefined;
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

/**
 * Queues chosen pictures for an editor and exposes their previews and outcomes.
 */
export function createPictureUploads(): PictureUploads {
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  const idleListeners = new Set<() => void>();
  const preparing = new Map<symbol, number>();
  let chain = Promise.resolve();
  let destroyed = false;
  const getWorkingCount = () => {
    const queued = [...entries.values()].filter(({ state }) => {
      return state.status === "working";
    }).length;
    return [...preparing.values()].reduce((count, files) => {
      return count + files;
    }, queued);
  };
  const notify = () => {
    listeners.forEach((listener) => {
      return listener();
    });
    if (getWorkingCount() === 0) {
      idleListeners.forEach((resolve) => {
        return resolve();
      });
      idleListeners.clear();
    }
  };
  const revoke = (entry: Entry) => {
    if (entry.state.status === "working") {
      URL.revokeObjectURL(entry.state.previewAddress);
    }
  };
  const enqueue = (entry: Entry) => {
    chain = chain.then(async () => {
      const { options } = entry;
      if (destroyed || entries.get(options.key) !== entry) {
        return;
      }
      try {
        const accountId = await entry.account;
        if (destroyed || entries.get(options.key) !== entry) {
          return;
        }
        if (accountId === undefined) {
          throw new Error("No signed-in account");
        }
        const result = await DataPagePictureClient.upload({
          dataPageId: options.dataPageId,
          file: options.file,
          expectedAccountId: accountId,
        });
        if (destroyed || entries.get(options.key) !== entry) {
          return;
        }
        revoke(entry);
        if (result.status === "stored") {
          entries.delete(options.key);
          try {
            options.onStored({
              fileId: result.fileId,
              width: result.width,
              height: result.height,
            });
          } catch (error) {
            Logger.error(error, {
              devMsg: "A stored picture could not be applied",
            });
          }
        } else {
          entry.state = result;
        }
      } catch (error) {
        if (!destroyed && entries.get(options.key) === entry) {
          Logger.error(error, { devMsg: "A picture could not be uploaded" });
          revoke(entry);
          entry.state = { status: "failed" };
        }
      } finally {
        notify();
      }
    });
  };
  const start = (options: StartOptions) => {
    if (destroyed) {
      return;
    }
    const previous = entries.get(options.key);
    if (previous) {
      revoke(previous);
    }
    const entry: Entry = {
      options,
      account:
        options.expectedAccountId !== undefined
          ? Promise.resolve(options.expectedAccountId)
          : AuthClient.getCurrentSession()
              .then((session) => {
                return session?.user.id as User.Id | undefined;
              })
              .catch(() => {
                return undefined;
              }),
      state: {
        status: "working",
        previewAddress: URL.createObjectURL(options.file),
      },
    };
    entries.set(options.key, entry);
    notify();
    enqueue(entry);
  };
  return {
    beginPreparation: (fileCount) => {
      if (destroyed || fileCount <= 0) {
        return () => {};
      }
      const key = Symbol();
      preparing.set(key, fileCount);
      notify();
      return () => {
        if (preparing.delete(key)) {
          notify();
        }
      };
    },
    start,
    tryAgain: (key) => {
      const entry = entries.get(key);
      if (!entry || entry.state.status === "working" || destroyed) {
        return;
      }
      entry.state = {
        status: "working",
        previewAddress: URL.createObjectURL(entry.options.file),
      };
      notify();
      enqueue(entry);
    },
    discard: (key, onStored) => {
      const entry = entries.get(key);
      if (
        !entry ||
        destroyed ||
        (onStored !== undefined && entry.options.onStored !== onStored)
      ) {
        return;
      }
      revoke(entry);
      entries.delete(key);
      notify();
    },
    get: (key) => {
      return entries.get(key)?.state;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getWorkingCount,
    waitUntilIdle: () => {
      if (getWorkingCount() === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        return idleListeners.add(resolve);
      });
    },
    destroy: () => {
      destroyed = true;
      entries.forEach(revoke);
      entries.clear();
      preparing.clear();
      notify();
      listeners.clear();
    },
  };
}
