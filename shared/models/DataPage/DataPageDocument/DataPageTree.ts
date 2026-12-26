import { uuid } from "$/lib/uuid.ts";
import {
  DATA_PAGE_WIDTH_UNITS,
  getStoredBlockProblems,
  isPageOnlyStoredBlock,
  MAX_BLOCK_DEPTH,
} from "$/models/DataPage/DataPageDocument/DataPageBlockSchema.ts";
import { blocksToJson } from "$/models/DataPage/DataPageDocument/DataPageJson.ts";
import type {
  DataPageBlock,
  DataPageCellBlock,
  DataPageColumn,
  DataPageDocumentT,
  DataPagePlacedPicture,
  DataPageRowBlock,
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

function _getLockedSubtreeProblems(blocks: readonly DataPageBlock[]): string[] {
  return blocks.flatMap((block) => {
    if (block.type === "unknown") {
      return [];
    }
    const ownProblems = getStoredBlockProblems(blocksToJson([block])[0]).map(
      (problem) => {
        return `Block ${block.id}: ${problem}`;
      },
    );
    return [
      ...ownProblems,
      ..._getLockedSubtreeProblems(_getInnerBlocks(block)),
    ];
  });
}

function _getMatchingChildrenProblems(options: {
  before: DataPageBlock;
  after: DataPageBlock;
  depth: number;
}): string[] {
  const { before, after, depth } = options;
  const nextDepth = depth + 1;
  if (before.type === "container" && after.type === "container") {
    return getBlockTreeStorageProblems({
      beforeBlocks: before.blocks,
      afterBlocks: after.blocks,
      depth: nextDepth,
    });
  }
  if (before.type === "row" && after.type === "row") {
    return before.columns.flatMap((column, index) => {
      return getBlockTreeStorageProblems({
        beforeBlocks: column.blocks,
        afterBlocks: after.columns[index]?.blocks ?? [],
        depth: nextDepth,
      });
    });
  }
  if (before.type === "canvas" && after.type === "canvas") {
    return before.items.flatMap((item, index) => {
      return getBlockTreeStorageProblems({
        beforeBlocks: item.blocks,
        afterBlocks: after.items[index]?.blocks ?? [],
        depth: nextDepth,
      });
    });
  }
  return [];
}

/**
 * Compares blocks before and after a JSON round trip at matching positions,
 * reporting known blocks that locked and unknown blocks that reopened.
 */
export function getBlockTreeStorageProblems(options: {
  beforeBlocks: readonly DataPageBlock[];
  afterBlocks: readonly DataPageBlock[];
  depth?: number;
}): string[] {
  const { beforeBlocks, afterBlocks, depth = 0 } = options;
  return beforeBlocks.flatMap((before, index) => {
    const after = afterBlocks[index];
    if (!after) {
      return [];
    }
    if (before.type === "unknown") {
      if (after.type === "unknown" || after.type === "gadget") {
        return [];
      }
      return [
        `Block ${after.id}: unknown block would be read as ${after.type}`,
      ];
    }
    if (after.type === "unknown") {
      const problems =
        depth > MAX_BLOCK_DEPTH
          ? ["nested too deeply"]
          : getStoredBlockProblems(blocksToJson([before])[0]);
      const ownProblems =
        problems.length > 0 ? problems : [`a ${before.type} cannot go here`];
      return [
        ...ownProblems.map((problem) => {
          return `Block ${before.id}: ${problem}`;
        }),
        ..._getLockedSubtreeProblems(_getInnerBlocks(before)),
      ];
    }
    if (before.type !== after.type || before.id !== after.id) {
      return [
        `Block ${before.id}: block would be read as ${after.type} ${after.id}`,
      ];
    }
    return _getMatchingChildrenProblems({ before, after, depth });
  });
}

/** Blocks and everything inside them, each before what it holds. */
export function getAllBlocks(
  blocks: readonly DataPageBlock[],
): DataPageBlock[] {
  return blocks.flatMap((block) => {
    return [block, ...getAllBlocks(_getInnerBlocks(block))];
  });
}

/** The cover, the logo, and the picture of every filled image block. */
export function getPlacedPictures(
  document: Readonly<DataPageDocumentT>,
): DataPagePlacedPicture[] {
  const { cover, logo } = document.header;
  const candidates = [
    { place: "cover" as const, blockId: undefined, ...cover },
    { place: "logo" as const, blockId: undefined, ...logo },
    ...getAllBlocks(document.blocks).flatMap((block) => {
      const {
        id: blockId,
        picture,
        alt,
      } = block.type === "image" ? block : { id: "", picture: null, alt: "" };
      return [{ place: "block" as const, blockId, picture, alt }];
    }),
  ];
  return candidates.flatMap(({ place, blockId, picture, alt = "" }) => {
    return picture ? [{ place, blockId, picture, alt }] : [];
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

/**
 * Removes colliding optional filters on a read-only newer-version preview,
 * keeping each readable gadget's first unique own filter and dropping
 * conflicting page filters or duplicate own filters.
 */
export function dedupeNewerFilters(
  document: Readonly<DataPageDocumentT>,
): DataPageDocumentT {
  const seenFilterIds = new Set<string>();
  const blocks = mapAllBlocks(document.blocks, (block) => {
    if (block.type !== "gadget" || !block.ownFilters) {
      return block;
    }
    const ownFilters = block.ownFilters.filter(({ id }) => {
      if (seenFilterIds.has(id)) {
        return false;
      }
      seenFilterIds.add(id);
      return true;
    });
    return ownFilters.length === block.ownFilters.length
      ? block
      : { ...block, ownFilters };
  });
  const filters = document.filters.filter(({ id }) => {
    return !seenFilterIds.has(id);
  });
  return { ...document, filters, blocks };
}

/**
 * Column widths scaled to fill a row, keeping their proportions. Rounding
 * cumulative boundaries keeps each column within one unit of its ideal width.
 */
export function makeFullRowWidths(widths: readonly number[]): number[] {
  const total = widths.reduce((sum, width) => {
    return sum + width;
  }, 0);
  let sourceEnd = 0;
  let scaledEnd = 0;
  return widths.map((width, index) => {
    sourceEnd += width;
    const remainingColumns = widths.length - index - 1;
    const idealEnd = Math.round((sourceEnd * DATA_PAGE_WIDTH_UNITS) / total);
    const nextEnd = Math.min(
      Math.max(scaledEnd + 1, idealEnd),
      DATA_PAGE_WIDTH_UNITS - remainingColumns,
    );
    const result = nextEnd - scaledEnd;
    scaledEnd = nextEnd;
    return result;
  });
}

/** A blank line to type in, for a place that would otherwise be empty. */
export function makeBlankParagraph(): DataPageTextBlock {
  return { type: "paragraph", id: uuid(), content: [] };
}

function _hasPageOnlyUnknown(blocks: readonly DataPageBlock[]): boolean {
  return getAllBlocks(blocks).some((block) => {
    return block.type === "unknown" && isPageOnlyStoredBlock(block.raw);
  });
}

function _keepRowWithBlankColumn(options: {
  row: DataPageRowBlock;
  survivingColumn: DataPageColumn;
}): DataPageRowBlock {
  const { row, survivingColumn } = options;
  const vacatedColumn = row.columns.find((column) => {
    return column.id !== survivingColumn.id;
  });
  const keptColumns = vacatedColumn
    ? row.columns.flatMap((column) => {
        if (column.id === survivingColumn.id) {
          return [survivingColumn];
        }
        if (column.id === vacatedColumn.id) {
          return [{ ...vacatedColumn, blocks: [makeBlankParagraph()] }];
        }
        return [];
      })
    : [
        survivingColumn,
        {
          id: uuid(),
          width: survivingColumn.width,
          blocks: [makeBlankParagraph()],
        },
      ];
  const widths = makeFullRowWidths(
    keptColumns.map(({ width }) => {
      return width;
    }),
  );
  return {
    ...row,
    columns: keptColumns.map((column, index) => {
      return { ...column, width: widths[index]! };
    }),
  };
}

/** The blocks a row becomes once some of its columns are gone. */
function _repairRow(options: {
  row: DataPageRowBlock;
  columns: DataPageColumn[];
}): DataPageBlock[] {
  const { row, columns } = options;
  if (columns.length === row.columns.length) {
    return [{ ...row, columns }];
  }
  if (columns.length === 0) {
    return [];
  }
  if (columns.length === 1) {
    const survivingColumn = columns[0]!;
    if (_hasPageOnlyUnknown(survivingColumn.blocks)) {
      return [_keepRowWithBlankColumn({ row, survivingColumn })];
    }
    const [first, ...rest] = survivingColumn.blocks;
    // The space above belongs to the line, so what is left takes it over.
    return first === undefined
      ? []
      : first.type === "unknown" || row.spaceAbove === undefined
        ? [first, ...rest]
        : [{ ...first, spaceAbove: row.spaceAbove }, ...rest];
  }
  const widths = makeFullRowWidths(
    columns.map(({ width }) => {
      return width;
    }),
  );
  return [
    {
      ...row,
      columns: columns.map((column, index) => {
        return { ...column, width: widths[index]! };
      }),
    },
  ];
}

/** Drops blocks, then whatever that leaves empty, at every depth. */
export function filterAllBlocks<TBlock extends DataPageBlock>(
  blocks: readonly TBlock[],
  isKept: (block: DataPageBlock) => boolean,
): TBlock[] {
  const filterCells = <TCell extends { blocks: DataPageCellBlock[] }>(
    cells: readonly TCell[],
  ): TCell[] => {
    return cells
      .map((cell) => {
        return { ...cell, blocks: filterAllBlocks(cell.blocks, isKept) };
      })
      .filter((cell) => {
        return cell.blocks.length > 0;
      });
  };
  const filterInside = (block: DataPageBlock): DataPageBlock[] => {
    switch (block.type) {
      case "container": {
        const inside = filterAllBlocks(block.blocks, isKept);
        return inside.length > 0 ? [{ ...block, blocks: inside }] : [];
      }
      case "row":
        return _repairRow({ row: block, columns: filterCells(block.columns) });
      case "canvas":
        return [{ ...block, items: filterCells(block.items) }];
      default:
        return [block];
    }
  };
  // A block only ever becomes itself, or blocks that were in its columns,
  // so what comes out fits where it was.
  return blocks.filter(isKept).flatMap(filterInside) as TBlock[];
}
