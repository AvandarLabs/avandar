import { uuid } from "$/lib/uuid.ts";
import type { DataPageTextBlock } from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";

/** Makes the empty paragraph used to keep a page or column editable. */
export function makeBlankDataPageParagraph(): DataPageTextBlock {
  return { type: "paragraph", id: uuid(), content: [] };
}
