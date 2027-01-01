import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots.ts";
import { getLeftOutBlocks } from "$/models/DataPage/reader/getLeftOutBlocks/getLeftOutBlocks.ts";

/** A block without the notes to its author. */
function _withoutHints(block: DataPageDocument.Block): DataPageDocument.Block {
  switch (block.type) {
    case "paragraph":
    case "heading":
    case "quote": {
      const { hint: _hint, ...blockWithoutHint } = block;
      return blockWithoutHint;
    }
    case "list":
      return {
        ...block,
        list: EmptySpots.getListWithoutEmptySpots(block.list) ?? block.list,
      };
    default:
      return block;
  }
}

/** The top of a page without the parts that are turned on but still empty. */
function _withoutEmptyParts(
  header: Readonly<DataPageDocument.Header>,
): DataPageDocument.Header {
  const { subtitle, author, date, cover, logo, ...rest } = header;
  return {
    ...rest,
    ...(subtitle?.trim() ? { subtitle } : {}),
    ...(author?.trim() ? { author } : {}),
    ...(date?.trim() ? { date } : {}),
    ...(cover?.picture ? { cover } : {}),
    ...(logo?.picture ? { logo } : {}),
  };
}

/**
 * Prepares a data page for display to readers. Removes unfilled spots, hints,
 * unreadable blocks, and headings or boxes left empty by those omissions.
 * Surviving blocks keep their IDs and columns fill the available row width.
 */
export function makeReaderDocument(
  document: Readonly<DataPageDocument.T>,
): DataPageDocument.T {
  const leftOut = getLeftOutBlocks(document);
  const kept = DataPageDocument.filterBlocks(document, (block) => {
    return !leftOut.has(block);
  });
  const readerDocument = DataPageDocument.mapBlocks(kept, _withoutHints);
  return {
    ...readerDocument,
    header: _withoutEmptyParts(readerDocument.header),
  };
}
