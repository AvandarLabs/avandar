import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts";

function _makeInlineText(text: string): DataPageDocument.Inline[] {
  return [{ type: "text", text }];
}

function _makeParagraph(id: string): DataPageDocument.TextBlock {
  return { type: "paragraph", id, content: _makeInlineText(id) };
}

function _makeEmptySpot(id: string): DataPageDocument.TextBlock {
  return { type: "paragraph", id, content: [], hint: "Say what changed" };
}

function _makeHeading({
  level,
  id,
}: Readonly<{ level: 1 | 2; id: string }>): Extract<
  DataPageDocument.TextBlock,
  { type: "heading" }
> {
  return { type: "heading", id, level, content: _makeInlineText(id) };
}

function _makeNumberBlock({
  id,
  sql,
}: Readonly<{ id: string; sql: string }>): DataPageDocument.GadgetBlock {
  return { type: "gadget", id, kind: "number", settings: { query: { sql } } };
}

function _makeRow(
  columns: readonly DataPageDocument.CellBlock[][],
): DataPageDocument.RowBlock {
  return {
    type: "row",
    id: "row",
    columns: columns.map((blocks, index) => {
      return {
        id: `column-${index}`,
        width: DataPageDocument.WIDTH_UNITS / columns.length,
        blocks,
      };
    }),
  };
}

function _makePage(blocks: DataPageDocument.Block[]): DataPageDocument.T {
  return { ...DataPageDocument.makeEmpty(), blocks };
}

function _readBlocks(
  blocks: DataPageDocument.Block[],
): DataPageDocument.Block[] {
  return makeReaderDocument(_makePage(blocks)).blocks;
}

/** Makes authored page blocks for reader layout and content tests. */
export const ReaderDocumentTestFixtures = {
  /** Creates inline text for a reader document test. */
  makeInlineText: _makeInlineText,
  /** Creates a filled reader paragraph. */
  makeParagraph: _makeParagraph,
  /** Creates an unfilled paragraph with a hint. */
  makeEmptySpot: _makeEmptySpot,
  /** Creates a reader heading at the requested level. */
  makeHeading: _makeHeading,
  /** Creates a number gadget with the supplied query. */
  makeNumberBlock: _makeNumberBlock,
  /** Creates a row with equal-width columns. */
  makeRow: _makeRow,
  /** Wraps the supplied blocks in a minimal data page. */
  makePage: _makePage,
  /** Converts authored blocks to reader blocks. */
  readBlocks: _readBlocks,
};
