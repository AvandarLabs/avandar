import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

type StoredPage = { revision: number; document: unknown };

function _read(key: string): StoredPage | undefined {
  const raw = localStorage.getItem(key);
  if (raw === null) {
    return undefined;
  }
  const stored: unknown = JSON.parse(raw);
  if (
    typeof stored !== "object" ||
    stored === null ||
    !("document" in stored) ||
    !("revision" in stored) ||
    typeof stored.revision !== "number" ||
    !Number.isSafeInteger(stored.revision) ||
    stored.revision < 0
  ) {
    throw new Error("Invalid stored page envelope");
  }
  return { revision: stored.revision, document: stored.document };
}

let isHandlingPageHide = false;
if (typeof window !== "undefined") {
  window.addEventListener(
    "pagehide",
    () => {
      isHandlingPageHide = true;
      queueMicrotask(() => {
        isHandlingPageHide = false;
      });
    },
    { capture: true },
  );
}

function _saveSync(options: {
  key: string;
  document: DataPageDocument.T;
  revision: number;
}): SaveDataPageResult {
  const { key, document, revision } = options;
  try {
    if (revision >= Number.MAX_SAFE_INTEGER) {
      return { status: "failed" };
    }
    const payload = JSON.stringify({
      revision: revision + 1,
      document: DataPageDocument.toJson(document),
    });
    if ((_read(key)?.revision ?? 0) !== revision) {
      return { status: "stale" };
    }
    localStorage.setItem(key, payload);
    return { status: "saved", revision: revision + 1 };
  } catch {
    return { status: "failed" };
  }
}

/**
 * Keeps one page in this browser, for trying the editor without a server. It
 * follows the same rules as a server: a save with an old revision is refused,
 * for example from a second tab.
 */
export function createBrowserDataPageStore(
  options: Readonly<{ key: string }>,
): DataPageStore {
  const { key } = options;
  return {
    load: async () => {
      const stored = _read(key);
      return stored
        ? {
            ...DataPageDocument.fromJson(stored.document, { isGadgetReadable }),
            revision: stored.revision,
          }
        : {
            status: "ready",
            document: DataPageDocument.makeEmpty(),
            revision: 0,
          };
    },
    save: async (document, revision) => {
      const save = () => {
        return _saveSync({ key, document, revision });
      };
      if (
        isHandlingPageHide ||
        typeof navigator === "undefined" ||
        !navigator.locks
      ) {
        return save();
      }
      try {
        return await navigator.locks.request(
          `avandar:data-page-store:${key}`,
          save,
        );
      } catch {
        return save();
      }
    },
  };
}
