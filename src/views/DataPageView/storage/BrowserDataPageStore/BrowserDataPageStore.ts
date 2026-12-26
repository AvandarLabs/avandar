import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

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
      try {
        if ((_read(key)?.revision ?? 0) !== revision) {
          return { status: "stale" };
        }
        if (revision >= Number.MAX_SAFE_INTEGER) {
          return { status: "failed" };
        }
        const page: StoredPage = {
          revision: revision + 1,
          document: DataPageDocument.toJson(document),
        };
        localStorage.setItem(key, JSON.stringify(page));
        return { status: "saved", revision: page.revision };
      } catch {
        return { status: "failed" };
      }
    },
  };
}
