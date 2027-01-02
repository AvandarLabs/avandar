import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts";

/** Creates inline text for a reader document test. */
export function makeInlineText(text: string): DataPageDocument.Inline[] {
  return [{ type: "text", text }];
}

/** Creates a filled reader paragraph. */
export function makeParagraph(id: string): DataPageDocument.TextBlock {
  return { type: "paragraph", id, content: makeInlineText(id) };
}

/** Creates an unfilled paragraph with a hint. */
export function makeEmptySpot(id: string): DataPageDocument.TextBlock {
  return { type: "paragraph", id, content: [], hint: "Say what changed" };
}

/** Creates a reader heading at the requested level. */
export function makeHeading({
  level,
  id,
}: Readonly<{ level: 1 | 2; id: string }>): Extract<
  DataPageDocument.TextBlock,
  { type: "heading" }
> {
  return { type: "heading", id, level, content: makeInlineText(id) };
}

/** Creates a number gadget with the supplied query. */
export function makeNumberBlock({
  id,
  sql,
}: Readonly<{ id: string; sql: string }>): DataPageDocument.GadgetBlock {
  return { type: "gadget", id, kind: "number", settings: { query: { sql } } };
}

/** Creates a row with equal-width columns. */
export function makeRow(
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

/** Wraps the supplied blocks in a minimal data page. */
export function makePage(blocks: DataPageDocument.Block[]): DataPageDocument.T {
  return { ...DataPageDocument.makeEmpty(), blocks };
}

/** Converts authored blocks to reader blocks. */
export function readBlocks(
  blocks: DataPageDocument.Block[],
): DataPageDocument.Block[] {
  return makeReaderDocument(makePage(blocks)).blocks;
}
