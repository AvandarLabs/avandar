import { afterEach, beforeEach, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageSaver } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/createDataPageSaver";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

/** Gives the saver tests a fake clock for each test. */
export function registerSavingTestTimers(): void {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

/** A saver whose store answers with `results`, one for each save. */
function _setUp(results: SaveDataPageResult[]) {
  const save = vi.fn<DataPageStore["save"]>(async () => {
    return results.shift() ?? { status: "failed" };
  });
  const document = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Cases" },
  };
  const saver = createDataPageSaver({
    store: { save, load: vi.fn() },
    revision: 4,
    getPage: () => {
      return { document, pageType: "article" };
    },
  });
  return { save, saver, document };
}

/** Prepares one editor save fixture with isolated fake timers. */
export const setUpSavingTest: typeof _setUp = _setUp;
