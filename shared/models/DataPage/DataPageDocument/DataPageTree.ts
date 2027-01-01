import { prop, propNotEq } from "@avandar/utils";
import { match, P } from "ts-pattern";
import { uuid } from "$/lib/uuid.ts";
import {
  DATA_PAGE_WIDTH_UNITS,
  getStoredBlockProblems,
  isPageOnlyStoredBlock,
  MAX_BLOCK_DEPTH,
} from "$/models/DataPage/DataPageDocument/DataPageBlockSchema.ts";
import { DATA_PAGE_LEAF_BLOCK_TYPES } from "$/models/DataPage/DataPageDocument/DataPageDocument.constants.ts";
import { DataPageJson } from "$/models/DataPage/DataPageDocument/DataPageJson.ts";
import { getCanvasItemStackOrder } from "$/models/DataPage/getCanvasItemStackOrder.ts";
import type {
  DataPageBlock,
  DataPageBlockList,
  DataPageCellBlock,
  DataPageColumn,
  DataPageDocumentT,
  DataPagePlacedPicture,
  DataPageRowBlock,
  DataPageTextBlock,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";

const LEAF_BLOCK_TYPE = P.union(...DATA_PAGE_LEAF_BLOCK_TYPES, "unknown");

type CanvasOrder = "paint" | "reading";

function _getInnerBlocks(
  block: DataPageBlock,
  canvasOrder: CanvasOrder = "paint",
): DataPageBlock[] {
  return match(block)
    .with({ type: "container" }, ({ blocks }) => {
      return blocks;
    })
    .with({ type: "row" }, ({ columns }) => {
      return columns.flatMap(prop("blocks"));
    })
    .with({ type: "canvas" }, ({ items }) => {
      if (canvasOrder === "reading") {
        return getCanvasItemStackOrder(items).flatMap((index) => {
          return items[index]!.blocks;
        });
      }
      return items.flatMap(prop("blocks"));
    })
    .with({ type: LEAF_BLOCK_TYPE }, () => {
      return [];
    })
    .exhaustive();
}

function _getLockedSubtreeProblems(blocks: readonly DataPageBlock[]): string[] {
  return blocks.flatMap((block) => {
    if (block.type === "unknown") {
      return [];
    }
    const ownProblems = getStoredBlockProblems(
      DataPageJson.makeJsonFromBlocks([block])[0],
    ).map((problem) => {
      return `Block ${block.id}: ${problem}`;
    });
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
    return _getBlockTreeStorageProblems({
      beforeBlocks: before.blocks,
      afterBlocks: after.blocks,
      depth: nextDepth,
    });
  }
  if (before.type === "row" && after.type === "row") {
    return before.columns.flatMap((column, index) => {
      return _getBlockTreeStorageProblems({
        beforeBlocks: column.blocks,
        afterBlocks: after.columns[index]?.blocks ?? [],
        depth: nextDepth,
      });
    });
  }
  if (before.type === "canvas" && after.type === "canvas") {
    return before.items.flatMap((item, index) => {
      return _getBlockTreeStorageProblems({
        beforeBlocks: item.blocks,
        afterBlocks: after.items[index]?.blocks ?? [],
        depth: nextDepth,
      });
    });
  }
  return [];
}

function _getBlockTreeStorageProblems(options: {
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
          : getStoredBlockProblems(
              DataPageJson.makeJsonFromBlocks([before])[0],
            );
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

function _getAllBlocks(
  blocks: readonly DataPageBlock[],
  canvasOrder: CanvasOrder = "paint",
): DataPageBlock[] {
  return blocks.flatMap((block) => {
    const children = _getInnerBlocks(block, canvasOrder);
    return [block, ..._getAllBlocks(children, canvasOrder)];
  });
}

function _getInnerLists(block: DataPageBlock): Array<readonly DataPageBlock[]> {
  return match(block)
    .with({ type: "container" }, ({ blocks }) => {
      return [blocks];
    })
    .with({ type: "row" }, ({ columns }) => {
      return columns.map(prop("blocks"));
    })
    .with({ type: "canvas" }, ({ items }) => {
      return items.map(prop("blocks"));
    })
    .with({ type: LEAF_BLOCK_TYPE }, () => {
      return [];
    })
    .exhaustive();
}

function _getAllBlockLists(
  blocks: readonly DataPageBlock[],
  parent?: DataPageBlock,
): DataPageBlockList[] {
  return [
    ...blocks.flatMap((block) => {
      return _getInnerLists(block).flatMap((innerList) => {
        return _getAllBlockLists(innerList, block);
      });
    }),
    { parent, blocks },
  ];
}

function _getPlacedPictures(
  document: Readonly<DataPageDocumentT>,
): DataPagePlacedPicture[] {
  const { cover, logo } = document.header;
  const candidates = [
    { place: "cover" as const, blockId: undefined, ...cover },
    { place: "logo" as const, blockId: undefined, ...logo },
    ..._getAllBlocks(document.blocks).flatMap((block) => {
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

function _mapAllBlocks<TBlock extends DataPageBlock>(
  blocks: readonly TBlock[],
  update: (block: DataPageBlock) => DataPageBlock,
): TBlock[] {
  const mapCell = <TCell extends { blocks: DataPageCellBlock[] }>(
    cell: TCell,
  ): TCell => {
    return { ...cell, blocks: _mapAllBlocks(cell.blocks, update) };
  };
  const mapInside = (block: DataPageBlock): DataPageBlock => {
    return match(block)
      .with({ type: "container" }, (container) => {
        return {
          ...container,
          blocks: _mapAllBlocks(container.blocks, update),
        };
      })
      .with({ type: "row" }, (row) => {
        return { ...row, columns: row.columns.map(mapCell) };
      })
      .with({ type: "canvas" }, (canvas) => {
        return { ...canvas, items: canvas.items.map(mapCell) };
      })
      .with({ type: LEAF_BLOCK_TYPE }, (leaf) => {
        return leaf;
      })
      .exhaustive();
  };
  // `update` promises a block that fits where the old one was.
  return blocks.map((block) => {
    return update(mapInside(block)) as TBlock;
  });
}

function _dedupeNewerFilters(
  document: Readonly<DataPageDocumentT>,
): DataPageDocumentT {
  const seenFilterIds = new Set<string>();
  const blocks = _mapAllBlocks(document.blocks, (block) => {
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

function _makeFullRowWidths(widths: readonly number[]): number[] {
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

function _makeBlankParagraph(): DataPageTextBlock {
  return { type: "paragraph", id: uuid(), content: [] };
}

function _keepRowWithBlankColumn(options: {
  row: DataPageRowBlock;
  survivingColumn: DataPageColumn;
}): DataPageRowBlock {
  const { row, survivingColumn } = options;
  const vacatedColumn = row.columns.find(propNotEq("id", survivingColumn.id));
  const keptColumns = vacatedColumn
    ? row.columns.flatMap((column) => {
        if (column.id === survivingColumn.id) {
          return [survivingColumn];
        }
        if (column.id === vacatedColumn.id) {
          return [{ ...vacatedColumn, blocks: [_makeBlankParagraph()] }];
        }
        return [];
      })
    : [
        survivingColumn,
        {
          id: uuid(),
          width: survivingColumn.width,
          blocks: [_makeBlankParagraph()],
        },
      ];
  const widths = _makeFullRowWidths(keptColumns.map(prop("width")));
  return {
    ...row,
    columns: keptColumns.map((column, index) => {
      return { ...column, width: widths[index]! };
    }),
  };
}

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
    if (
      _getAllBlocks(survivingColumn.blocks).some((block) => {
        return block.type === "unknown" && isPageOnlyStoredBlock(block.raw);
      })
    ) {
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
  const widths = _makeFullRowWidths(columns.map(prop("width")));
  return [
    {
      ...row,
      columns: columns.map((column, index) => {
        return { ...column, width: widths[index]! };
      }),
    },
  ];
}

function _filterAllBlocks<TBlock extends DataPageBlock>(
  blocks: readonly TBlock[],
  isKept: (block: DataPageBlock) => boolean,
): TBlock[] {
  const filterCells = <TCell extends { blocks: DataPageCellBlock[] }>(
    cells: readonly TCell[],
  ): TCell[] => {
    return cells
      .map((cell) => {
        return { ...cell, blocks: _filterAllBlocks(cell.blocks, isKept) };
      })
      .filter((cell) => {
        return cell.blocks.length > 0;
      });
  };
  const filterInside = (block: DataPageBlock): DataPageBlock[] => {
    return match(block)
      .with({ type: "container" }, (container) => {
        const inside = _filterAllBlocks(container.blocks, isKept);
        return inside.length > 0 ? [{ ...container, blocks: inside }] : [];
      })
      .with({ type: "row" }, (row) => {
        return _repairRow({ row, columns: filterCells(row.columns) });
      })
      .with({ type: "canvas" }, (canvas) => {
        return [{ ...canvas, items: filterCells(canvas.items) }];
      })
      .with({ type: LEAF_BLOCK_TYPE }, (leaf) => {
        return [leaf];
      })
      .exhaustive();
  };
  // A block only ever becomes itself, or blocks that were in its columns,
  // so what comes out fits where it was.
  return blocks.filter(isKept).flatMap(filterInside) as TBlock[];
}

/**
 * Tree traversal, filtering, mapping, and storage-diff helpers used by
 * `DataPageDocument`.
 */
export const DataPageTree = {
  /**
   * Compares blocks before and after a JSON round trip at matching positions,
   * reporting known blocks that locked and unknown blocks that reopened.
   */
  getBlockTreeStorageProblems: _getBlockTreeStorageProblems,

  /** Blocks in paint order by default, each before what it holds. */
  getAllBlocks: _getAllBlocks,

  /** Lists of siblings and their parents, innermost lists first. */
  getAllBlockLists: _getAllBlockLists,

  /** The cover, the logo, and the picture of every filled image block. */
  getPlacedPictures: _getPlacedPictures,

  /** Replaces blocks, inner ones first, so `update` sees finished insides. */
  mapAllBlocks: _mapAllBlocks,

  /**
   * Removes colliding optional filters on a read-only newer-version preview,
   * keeping each readable gadget's first unique own filter and dropping
   * conflicting page filters or duplicate own filters.
   */
  dedupeNewerFilters: _dedupeNewerFilters,

  /** A blank line to type in, for a place that would otherwise be empty. */
  makeBlankParagraph: _makeBlankParagraph,

  /** Drops blocks, then whatever that leaves empty, at every depth. */
  filterAllBlocks: _filterAllBlocks,
};
