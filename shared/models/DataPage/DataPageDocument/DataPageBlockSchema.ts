import { z } from "zod";
import {
  FilterSchema,
  hasExcessiveListDepth,
  IdSchema,
  InlinesSchema,
  ListSchema,
  PictureSchema,
} from "$/models/DataPage/DataPageDocument/DataPageFieldSchemas.ts";
import { hasOwnProto } from "$/models/DataPage/DataPageDocument/DataPageJson.ts";
import type {
  DataPageBlock,
  DataPageCellBlock,
  DataPageGadgetBlock,
  DataPageImageBlock,
  DataPageTextBlock,
  DataPageUnknownBlock,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";
import type { Json } from "$/types/database.types.ts";

/**
 * How many parts a row, or a canvas area's width, is divided into. Halves,
 * thirds, quarters, and fifths of it are all whole numbers.
 */
export const DATA_PAGE_WIDTH_UNITS = 1200;

/** Maximum container, row, or canvas nesting depth parsed as known blocks. */
export const MAX_BLOCK_DEPTH = 200;

const PixelsSchema = z.int().positive();
const PositionSchema = z.int().nonnegative();
const UnitsSchema = z.int().positive().max(DATA_PAGE_WIDTH_UNITS);
const WideSchema = z.literal(true).optional();
const HintSchema = z.string().optional();

const BLOCK_BASE = { id: IdSchema, spaceAbove: PositionSchema.optional() };
const TEXT_BASE = {
  ...BLOCK_BASE,
  align: z.enum(["center", "end"]).optional(),
};

const TextBlockSchema: z.ZodType<DataPageTextBlock> = z.discriminatedUnion(
  "type",
  [
    z.strictObject({
      ...TEXT_BASE,
      type: z.literal("paragraph"),
      content: InlinesSchema,
      hint: HintSchema,
    }),
    z.strictObject({
      ...TEXT_BASE,
      type: z.literal("heading"),
      level: z.literal([1, 2, 3, 4]),
      content: InlinesSchema,
      hint: HintSchema,
    }),
    z.strictObject({
      ...TEXT_BASE,
      type: z.literal("quote"),
      content: InlinesSchema,
      cite: z.string().optional(),
      hint: HintSchema,
    }),
    z.strictObject({ ...TEXT_BASE, type: z.literal("list"), list: ListSchema }),
    z.strictObject({
      ...TEXT_BASE,
      type: z.literal("code"),
      code: z.string(),
      language: z.string().optional(),
    }),
    z.strictObject({ ...TEXT_BASE, type: z.literal("divider") }),
  ],
);

const ImageBlockSchema: z.ZodType<DataPageImageBlock> = z.strictObject({
  ...BLOCK_BASE,
  type: z.literal("image"),
  picture: PictureSchema.nullable(),
  alt: z.string(),
  caption: z.string().optional(),
  width: PixelsSchema.optional(),
  height: PixelsSchema.optional(),
  wide: WideSchema,
});

const GadgetBlockSchema: z.ZodType<DataPageGadgetBlock> = z.strictObject({
  ...BLOCK_BASE,
  type: z.literal("gadget"),
  kind: z.string().min(1),
  name: z.string().optional(),
  hideName: z.literal(true).optional(),
  height: PixelsSchema.optional(),
  wide: WideSchema,
  // Boundary JSON validation runs before block parsing; keep the value as-is.
  settings: z.custom<Json>((settings) => {
    return settings !== undefined;
  }),
  pageFilters: z
    .union([z.literal("none"), z.strictObject({ except: z.array(IdSchema) })])
    .optional(),
  ownFilters: z
    .array(FilterSchema)
    .refine(
      (filters) => {
        const ids = filters.map(({ id }) => {
          return id;
        });
        return new Set(ids).size === filters.length;
      },
      { message: "Filter ids must be unique" },
    )
    .optional(),
  onSelect: z
    .strictObject({
      action: z.enum(["none", "filter", "openDataPage"]),
      targetId: z.string().optional(),
    })
    .optional(),
});

const CONTAINER_BASE = {
  ...BLOCK_BASE,
  type: z.literal("container"),
  title: z.string().optional(),
  maxWidth: z.enum(["narrow", "normal", "wide"]).optional(),
  surface: z.enum(["none", "subtle", "card", "info", "warning", "neutral"]),
};

const RAW_CELL = { id: IdSchema, blocks: z.array(z.unknown()).min(1) };

const ContainerShellSchema = z.strictObject({
  ...CONTAINER_BASE,
  blocks: z.array(z.unknown()).min(1),
});

const RowShellSchema = z.strictObject({
  ...BLOCK_BASE,
  type: z.literal("row"),
  wide: WideSchema,
  columns: z
    .array(z.strictObject({ ...RAW_CELL, width: UnitsSchema }))
    .min(2)
    .refine(
      (columns) => {
        const total = columns.reduce((sum, { width }) => {
          return sum + width;
        }, 0);
        return total === DATA_PAGE_WIDTH_UNITS;
      },
      { message: `Column widths must add up to ${DATA_PAGE_WIDTH_UNITS}` },
    ),
});

const CanvasShellSchema = z.strictObject({
  ...BLOCK_BASE,
  type: z.literal("canvas"),
  height: PixelsSchema,
  wide: WideSchema,
  items: z.array(
    z
      .strictObject({
        ...RAW_CELL,
        x: PositionSchema,
        y: PositionSchema,
        width: UnitsSchema,
        height: PixelsSchema,
      })
      .refine(
        ({ x, width }) => {
          return x + width <= DATA_PAGE_WIDTH_UNITS;
        },
        { message: "A canvas item must fit the area's width" },
      ),
  ),
});

type ParsedBlockShell =
  | DataPageTextBlock
  | DataPageImageBlock
  | DataPageGadgetBlock
  | z.infer<typeof ContainerShellSchema>
  | z.infer<typeof RowShellSchema>
  | z.infer<typeof CanvasShellSchema>;

/** Where a block sits. A cell is a column or an item on a canvas area. */
type BlockPlace = "page" | "cell";

/** The rules for one block type, or undefined where it may not go. */
function _getBlockSchema(options: {
  blockType: unknown;
  place: BlockPlace;
}): z.ZodType<ParsedBlockShell> | undefined {
  const { blockType, place } = options;
  switch (blockType) {
    case "paragraph":
    case "heading":
    case "quote":
    case "list":
    case "code":
    case "divider":
      return TextBlockSchema;
    case "image":
      return ImageBlockSchema;
    case "gadget":
      return GadgetBlockSchema;
    case "container":
      return ContainerShellSchema;
    case "row":
      return place === "page" ? RowShellSchema : undefined;
    case "canvas":
      return place === "page" ? CanvasShellSchema : undefined;
    default:
      return undefined;
  }
}

function _getBlockType(value: unknown): unknown {
  return typeof value === "object" && value !== null && "type" in value
    ? value.type
    : undefined;
}

/** Checks a block without inspecting child blocks or opaque gadget settings. */
function _hasBlockProto(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  if (Object.hasOwn(value, "__proto__")) {
    return true;
  }
  const record = value as Record<string, unknown>;
  return Object.entries(record).some(([key, part]) => {
    if (record.type === "gadget" && key === "settings") {
      return false;
    }
    if (record.type === "container" && key === "blocks") {
      return false;
    }
    if (
      (record.type === "row" && key === "columns") ||
      (record.type === "canvas" && key === "items")
    ) {
      return (
        Array.isArray(part) &&
        part.some((cell) => {
          if (typeof cell !== "object" || cell === null) {
            return false;
          }
          return (
            Object.hasOwn(cell, "__proto__") ||
            Object.entries(cell).some(([cellKey, cellPart]) => {
              return cellKey !== "blocks" && hasOwnProto(cellPart);
            })
          );
        })
      );
    }
    return hasOwnProto(part);
  });
}

function _readCellBlocks(options: {
  blocks: readonly unknown[];
  depth: number;
}): DataPageCellBlock[] {
  const { blocks, depth } = options;
  return blocks.map((child) => {
    // The rules for a cell leave out the blocks that only fit on the page.
    return _readBlock({
      value: child,
      place: "cell",
      depth,
    }) as DataPageCellBlock;
  });
}

function _hydrateCells<TCell extends { blocks: unknown[] }>(options: {
  cells: readonly TCell[];
  depth: number;
}): Array<Omit<TCell, "blocks"> & { blocks: DataPageCellBlock[] }> {
  const { cells, depth } = options;
  return cells.map((cell) => {
    return { ...cell, blocks: _readCellBlocks({ blocks: cell.blocks, depth }) };
  });
}

function _hydrateBlockChildren(options: {
  block: ParsedBlockShell;
  place: BlockPlace;
  depth: number;
}): DataPageBlock {
  const { block, place, depth } = options;
  const childDepth = depth + 1;
  switch (block.type) {
    case "container":
      return place === "page"
        ? {
            ...block,
            blocks: block.blocks.map((child) => {
              return _readBlock({
                value: child,
                place: "page",
                depth: childDepth,
              });
            }),
          }
        : {
            ...block,
            blocks: _readCellBlocks({
              blocks: block.blocks,
              depth: childDepth,
            }),
          };
    case "row":
      return {
        ...block,
        columns: _hydrateCells({ cells: block.columns, depth: childDepth }),
      };
    case "canvas":
      return {
        ...block,
        items: _hydrateCells({ cells: block.items, depth: childDepth }),
      };
    default:
      return block;
  }
}

function _readBlock(options: {
  value: unknown;
  place: BlockPlace;
  depth: number;
}): DataPageBlock {
  const { value, place, depth } = options;
  const unknownBlock: DataPageUnknownBlock = {
    type: "unknown",
    raw: value as Json,
  };
  if (depth > MAX_BLOCK_DEPTH) {
    return unknownBlock;
  }
  const blockType = _getBlockType(value);
  const schema = _getBlockSchema({ blockType, place });
  if (!schema) {
    return unknownBlock;
  }
  if (
    _hasBlockProto(value) ||
    (blockType === "list" && hasExcessiveListDepth(value))
  ) {
    return unknownBlock;
  }
  const parsed = schema.safeParse(value).data;
  if (!parsed) {
    return unknownBlock;
  }
  return _hydrateBlockChildren({ block: parsed, place, depth });
}

/**
 * Whether a raw stored block parses on the page itself but not inside a
 * column or canvas area, so lifting it out of a cell would unlock it.
 */
export function isPageOnlyStoredBlock(value: unknown): boolean {
  const blockType = _getBlockType(value);
  if (blockType !== "row" && blockType !== "canvas") {
    return false;
  }
  return _readBlock({ value, place: "page", depth: 0 }).type !== "unknown";
}

/** Any block, on the page itself or in a container on it. */
export const PageBlockSchema: z.ZodType<DataPageBlock> = z
  .unknown()
  .transform((value) => {
    return _readBlock({ value, place: "page", depth: 0 });
  });

/**
 * What stops a stored block from being read as its own type, for logs. Empty
 * when it reads well, wherever it sits.
 */
export function getStoredBlockProblems(value: unknown): string[] {
  const blockType = _getBlockType(value);
  const schema = _getBlockSchema({ blockType, place: "page" });
  if (!schema) {
    return [`No block of type ${String(blockType)}`];
  }
  if (_hasBlockProto(value)) {
    return ["Unrecognized key: __proto__"];
  }
  if (blockType === "list" && hasExcessiveListDepth(value)) {
    return ["list: Nested too deeply"];
  }
  return (schema.safeParse(value).error?.issues ?? []).map((issue) => {
    return `${issue.path.join(".")}: ${issue.message}`;
  });
}
