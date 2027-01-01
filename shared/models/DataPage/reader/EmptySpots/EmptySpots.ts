import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors.ts";

/** A part of a page that still waits for its author. */
export type EmptySpot =
  | { place: "title" | "subtitle" | "author" | "date" | "cover" | "logo" }
  | { place: "block"; blockId: string };

function _isBlankLine(content: readonly DataPageDocument.Inline[]): boolean {
  return content.every((inline) => {
    return inline.type === "hardBreak" || inline.text.trim() === "";
  });
}

function _getListWithoutEmptySpots(
  list: Readonly<DataPageDocument.List>,
): DataPageDocument.List | undefined {
  const items = list.items.flatMap((item): DataPageDocument.ListItem[] => {
    const { hint, lists = [], content } = item;
    const innerLists = lists.flatMap((innerList) => {
      return _getListWithoutEmptySpots(innerList) ?? [];
    });
    const isEmptySpot = hint !== undefined && _isBlankLine(content);
    if (isEmptySpot && innerLists.length === 0) {
      return [];
    }
    return [{ content, ...(innerLists.length > 0 ? { lists: innerLists } : {}) }];
  });
  return items.length > 0 ? { ...list, items } : undefined;
}

function _isEmptySpot(block: Readonly<DataPageDocument.Block>): boolean {
  switch (block.type) {
    case "paragraph":
    case "heading":
      return block.hint !== undefined && _isBlankLine(block.content);
    case "quote":
      return (
        block.hint !== undefined &&
        _isBlankLine(block.content) &&
        !block.cite?.trim()
      );
    case "list":
      return _getListWithoutEmptySpots(block.list) === undefined;
    case "image":
      return block.picture === null;
    case "gadget":
      return GadgetDescriptors.openBlock(block)?.isReady === false;
    default:
      return false;
  }
}

function _getEmptySpots(document: Readonly<DataPageDocument.T>): EmptySpot[] {
  const { header } = document;
  const headerSpots: Array<[Exclude<EmptySpot["place"], "block">, boolean]> = [
    ["cover", header.cover?.picture === null],
    ["logo", header.logo?.picture === null],
    ["title", header.title.trim() === ""],
    ["subtitle", header.subtitle?.trim() === ""],
    ["author", header.author?.trim() === ""],
    ["date", header.date?.trim() === ""],
  ];
  return [
    ...headerSpots.flatMap(([place, isEmpty]) => {
      return isEmpty ? [{ place }] : [];
    }),
    ...DataPageDocument.getBlocksInReadingOrder(document).flatMap(
      (block): EmptySpot[] => {
        return block.type !== "unknown" && _isEmptySpot(block)
          ? [{ place: "block", blockId: block.id }]
          : [];
      },
    ),
  ];
}

/** Finds parts an author still needs to fill in, for example for a checklist. */
export const EmptySpots = {
  /** The empty spots of a page, in reading order. */
  getAll: _getEmptySpots,
  /** Whether nothing of a block has been filled in, so readers never see it. */
  isEmptySpot: _isEmptySpot,
  /** A list without hints or unfilled entries, or undefined when none remain. */
  getListWithoutEmptySpots: _getListWithoutEmptySpots,
  /** Whether a line has nothing on it to read. */
  isBlankLine: _isBlankLine,
};
