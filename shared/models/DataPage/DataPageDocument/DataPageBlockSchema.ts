import { z } from "zod";
import {
  FilterSchema,
  IdSchema,
  InlinesSchema,
  ListSchema,
  PictureSchema,
} from "$/models/DataPage/DataPageDocument/DataPageFieldSchemas.ts";
import type {
  DataPageBlock,
  DataPageCanvasBlock,
  DataPageCellBlock,
  DataPageCellContainerBlock,
  DataPageContainerBlock,
  DataPageGadgetBlock,
  DataPageImageBlock,
  DataPageRowBlock,
  DataPageTextBlock,
  DataPageUnknownBlock,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";
import type { Json } from "$/types/database.types.ts";

/**
 * How many parts a row, or a canvas area's width, is divided into. Halves,
 * thirds, quarters, and fifths of it are all whole numbers.
 */
export const DATA_PAGE_WIDTH_UNITS = 1200;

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
  settings: z.json(),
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

/** Where a block sits. A cell is a column or an item on a canvas area. */
type BlockPlace = "page" | "cell";

/** The rules for one block type, or undefined where it may not go. */
function _getBlockSchema(options: {
  blockType: unknown;
  place: BlockPlace;
}): z.ZodType<DataPageBlock> | undefined {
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
      return place === "page" ? ContainerBlockSchema : CellContainerBlockSchema;
    case "row":
      return place === "page" ? RowBlockSchema : undefined;
    case "canvas":
      return place === "page" ? CanvasBlockSchema : undefined;
    default:
      return undefined;
  }
}

function _getBlockType(value: unknown): unknown {
  return typeof value === "object" && value !== null && "type" in value
    ? value.type
    : undefined;
}

/** Finds a structural key that strict Zod objects do not report. */
export function hasOwnProto(value: unknown, seen = new Set<object>()): boolean {
  if (typeof value !== "object" || value === null || seen.has(value)) {
    return false;
  }
  seen.add(value);
  return (
    Object.hasOwn(value, "__proto__") ||
    Object.values(value).some((child) => {
      return hasOwnProto(child, seen);
    })
  );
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

/**
 * Reads one block in one place. A block this version does not know, or one
 * whose fields do not fit, becomes `unknown` and never fails the page.
 */
function _readBlock(options: {
  value: unknown;
  place: BlockPlace;
}): DataPageBlock {
  const { value, place } = options;
  const schema = _getBlockSchema({ blockType: _getBlockType(value), place });
  const unknownBlock: DataPageUnknownBlock = {
    type: "unknown",
    raw: value as Json,
  };
  const parsed = _hasBlockProto(value)
    ? undefined
    : schema?.safeParse(value).data;
  if (
    parsed?.type === "gadget" &&
    typeof value === "object" &&
    value !== null &&
    "settings" in value
  ) {
    // Zod validates settings but can discard JSON object keys while parsing.
    return { ...parsed, settings: value.settings as Json };
  }
  return parsed ?? unknownBlock;
}

/** Any block, on the page itself or in a container on it. */
export const PageBlockSchema: z.ZodType<DataPageBlock> = z
  .unknown()
  .transform((value) => {
    return _readBlock({ value, place: "page" });
  });

const CellBlockSchema: z.ZodType<DataPageCellBlock> = z
  .unknown()
  .transform((value) => {
    // The rules for a cell leave out the blocks that only fit on the page.
    return _readBlock({ value, place: "cell" }) as DataPageCellBlock;
  });

const CELL = { id: IdSchema, blocks: z.array(CellBlockSchema).min(1) };

const ContainerBlockSchema: z.ZodType<DataPageContainerBlock> = z.strictObject({
  ...CONTAINER_BASE,
  blocks: z.array(PageBlockSchema).min(1),
});

const CellContainerBlockSchema: z.ZodType<DataPageCellContainerBlock> =
  z.strictObject({
    ...CONTAINER_BASE,
    blocks: z.array(CellBlockSchema).min(1),
  });

const RowBlockSchema: z.ZodType<DataPageRowBlock> = z.strictObject({
  ...BLOCK_BASE,
  type: z.literal("row"),
  wide: WideSchema,
  columns: z
    .array(z.strictObject({ ...CELL, width: UnitsSchema }))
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

const CanvasBlockSchema: z.ZodType<DataPageCanvasBlock> = z.strictObject({
  ...BLOCK_BASE,
  type: z.literal("canvas"),
  height: PixelsSchema,
  wide: WideSchema,
  items: z.array(
    z
      .strictObject({
        ...CELL,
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
  return (schema.safeParse(value).error?.issues ?? []).map((issue) => {
    return `${issue.path.join(".")}: ${issue.message}`;
  });
}
