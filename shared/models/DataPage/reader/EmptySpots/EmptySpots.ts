import { match, P } from "ts-pattern";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors.ts";

/** A part of a page that still waits for its author. */
export type EmptySpot =
  | { place: "title" | "subtitle" | "author" | "date" | "cover" | "logo" }
  | { place: "block"; blockId: string };

type BlockOmission = "emptySpot" | "listEntries" | undefined;

function _isBlankLine(content: readonly DataPageDocument.Inline[]): boolean {
  return content.every((inline) => {
    return inline.type === "hardBreak" || inline.text.trim() === "";
  });
}

function _isBlankList(list: Readonly<DataPageDocument.List>): boolean {
  return list.items.every(({ content, lists = [] }) => {
    return _isBlankLine(content) && lists.every(_isBlankList);
  });
}

function _getListForReaders(list: Readonly<DataPageDocument.List>): {
  list: DataPageDocument.List | undefined;
  hasOmittedEntries: boolean;
} {
  let hasOmittedEntries = false;
  const items = list.items.flatMap((item): DataPageDocument.ListItem[] => {
    const { hint, lists = [], content } = item;
    const innerLists = lists.flatMap((innerList) => {
      const result = _getListForReaders(innerList);
      hasOmittedEntries ||= result.hasOmittedEntries;
      return result.list ?? [];
    });
    const isEmptySpot = hint !== undefined && _isBlankLine(content);
    if (isEmptySpot && innerLists.length === 0) {
      hasOmittedEntries = true;
      return [];
    }
    return [
      { content, ...(innerLists.length > 0 ? { lists: innerLists } : {}) },
    ];
  });
  return {
    list: items.length > 0 ? { ...list, items } : undefined,
    hasOmittedEntries,
  };
}

const ALWAYS_FILLED_BLOCK_TYPE = P.union(
  "code",
  "divider",
  "row",
  "canvas",
  "container",
  "unknown",
);

function _getBlockOmission(
  inputBlock: Readonly<DataPageDocument.Block>,
): BlockOmission {
  return match(inputBlock)
    .with({ type: P.union("paragraph", "heading") }, (block) => {
      return block.hint !== undefined && _isBlankLine(block.content)
        ? "emptySpot"
        : undefined;
    })
    .with({ type: "quote" }, (block) => {
      return block.hint !== undefined &&
        _isBlankLine(block.content) &&
        !block.cite?.trim()
        ? "emptySpot"
        : undefined;
    })
    .with({ type: "list" }, (block) => {
      const result = _getListForReaders(block.list);
      if (result.list === undefined) {
        return "emptySpot";
      }
      return result.hasOmittedEntries ? "listEntries" : undefined;
    })
    .with({ type: "image" }, (block) => {
      return block.picture === null ? "emptySpot" : undefined;
    })
    .with({ type: "gadget" }, (block) => {
      return GadgetDescriptors.openBlock(block)?.isReady === false
        ? "emptySpot"
        : undefined;
    })
    .with({ type: ALWAYS_FILLED_BLOCK_TYPE }, () => {
      return undefined;
    })
    .exhaustive();
}

function _isEmptySpot(block: Readonly<DataPageDocument.Block>): boolean {
  return _getBlockOmission(block) === "emptySpot";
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

/**
 * Finds parts an author still needs to fill in, for example for a checklist.
 */
export const EmptySpots = {
  /** The empty spots of a page, in reading order. */
  getAll: _getEmptySpots,
  /** Whether nothing of a block has been filled in, so readers never see it. */
  isEmptySpot: _isEmptySpot,
  /** Classifies unfilled blocks and partially unfilled lists for filtering. */
  getBlockOmission: _getBlockOmission,
  /**
   * A list without hints, with whether any entries were omitted at any depth.
   */
  getListForReaders: _getListForReaders,
  /** Whether a line has nothing on it to read. */
  isBlankLine: _isBlankLine,
  /** Whether every entry and nested list has nothing to read. */
  isBlankList: _isBlankList,
};
