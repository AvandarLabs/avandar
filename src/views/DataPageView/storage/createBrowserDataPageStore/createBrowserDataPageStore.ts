import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { isDataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

type StoredPage = {
  revision: number;
  document: unknown;
  pageType: DataPageType;
};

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
  const pageType = "pageType" in stored ? stored.pageType : undefined;
  return {
    revision: stored.revision,
    document: stored.document,
    pageType: isDataPageType(pageType) ? pageType : "blank",
  };
}

function _saveSync(options: {
  key: string;
  document: DataPageDocument.T;
  revision: number;
  pageType: DataPageType;
}): SaveDataPageResult {
  const { key, document, revision, pageType } = options;
  try {
    if (revision >= Number.MAX_SAFE_INTEGER) {
      return { status: "failed" };
    }
    const payload = JSON.stringify({
      revision: revision + 1,
      document: DataPageDocument.toJson(document),
      pageType,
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
 * checks the stored revision before writing, so an older save is refused.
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
            pageType: stored.pageType,
          }
        : {
            status: "ready",
            document: DataPageDocument.makeEmpty(),
            revision: 0,
            pageType: "blank",
          };
    },
    save: async (document, revision, pageType) => {
      return _saveSync({ key, document, revision, pageType });
    },
  };
}
