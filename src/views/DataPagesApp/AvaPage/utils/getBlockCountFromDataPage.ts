import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaPageGenericData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

/**
 * Counts the blocks on a data page, returning zero when the config carries
 * none.
 *
 * A config written before the Ava Page shape existed carries no blocks at all,
 * which reads as zero rather than an error.
 */
export function getBlockCountFromDataPage(dataPage: DataPage.T): number {
  // The config column is JSON, so nothing at the type level guarantees the Ava
  // Page shape. `AvaPageGenericData` declares `content` as required, which
  // would make the zero fallback look dead, so this asserts only the part it
  // actually relies on: a `content` array that may be absent.
  const config = dataPage.config as {
    content?: AvaPageGenericData["content"];
  };
  return config.content?.length ?? 0;
}
