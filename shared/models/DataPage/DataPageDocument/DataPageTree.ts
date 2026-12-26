import { uuid } from "$/lib/uuid.ts";
import type {
  DataPageBlock,
  DataPageCellBlock,
  DataPageTextBlock,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";

/** The blocks directly inside a block. Empty for one that holds none. */
function _getInnerBlocks(block: DataPageBlock): DataPageBlock[] {
  switch (block.type) {
    case "container":
      return block.blocks;
    case "row":
      return block.columns.flatMap(({ blocks }) => {
        return blocks;
      });
    case "canvas":
      return block.items.flatMap(({ blocks }) => {
        return blocks;
      });
    default:
      return [];
  }
}

/** Blocks and everything inside them, each before what it holds. */
export function getAllBlocks(
  blocks: readonly DataPageBlock[],
): DataPageBlock[] {
  return blocks.flatMap((block) => {
    return [block, ...getAllBlocks(_getInnerBlocks(block))];
  });
}

/** Replaces blocks, inner ones first, so `update` sees finished insides. */
export function mapAllBlocks<TBlock extends DataPageBlock>(
  blocks: readonly TBlock[],
  update: (block: DataPageBlock) => DataPageBlock,
): TBlock[] {
  const mapCell = <TCell extends { blocks: DataPageCellBlock[] }>(
    cell: TCell,
  ): TCell => {
    return { ...cell, blocks: mapAllBlocks(cell.blocks, update) };
  };
  const mapInside = (block: DataPageBlock): DataPageBlock => {
    switch (block.type) {
      case "container":
        return { ...block, blocks: mapAllBlocks(block.blocks, update) };
      case "row":
        return { ...block, columns: block.columns.map(mapCell) };
      case "canvas":
        return { ...block, items: block.items.map(mapCell) };
      default:
        return block;
    }
  };
  // `update` promises a block that fits where the old one was.
  return blocks.map((block) => {
    return update(mapInside(block)) as TBlock;
  });
}

/** A blank line to type in, for a place that would otherwise be empty. */
export function makeBlankParagraph(): DataPageTextBlock {
  return { type: "paragraph", id: uuid(), content: [] };
}
