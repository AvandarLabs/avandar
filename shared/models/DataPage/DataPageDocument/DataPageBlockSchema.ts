import { prop } from "@avandar/utils";
import { match, P } from "ts-pattern";
import { z } from "zod";
import {
  DATA_PAGE_CONTAINER_MAX_WIDTHS,
  DATA_PAGE_CONTAINER_SURFACES,
  DATA_PAGE_GADGET_SELECT_ACTIONS,
  DATA_PAGE_LEAF_BLOCK_TYPES,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.constants.ts";
import {
  FilterSchema,
  hasExcessiveListDepth,
  IdSchema,
  InlinesSchema,
  ListSchema,
  PictureSchema,
  withOmittedUndefinedKeys,
} from "$/models/DataPage/DataPageDocument/DataPageFieldSchemas.ts";
import { DataPageJson } from "$/models/DataPage/DataPageDocument/DataPageJson.ts";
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

const TextBlockSchema: z.ZodType<DataPageTextBlock> = withOmittedUndefinedKeys(
  z.discriminatedUnion("type", [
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
  ]),
);

const ImageBlockSchema: z.ZodType<DataPageImageBlock> =
  withOmittedUndefinedKeys(
    z.strictObject({
      ...BLOCK_BASE,
      type: z.literal("image"),
      picture: PictureSchema.nullable(),
      alt: z.string(),
      caption: z.string().optional(),
      width: PixelsSchema.optional(),
      height: PixelsSchema.optional(),
      wide: WideSchema,
    }),
  );

const GadgetBlockSchema: z.ZodType<DataPageGadgetBlock> =
  withOmittedUndefinedKeys(
    z.strictObject({
      ...BLOCK_BASE,
      type: z.literal("gadget"),
      kind: z.string().min(1),
      name: z.string().optional(),
      hideName: z.literal(true).optional(),
      height: PixelsSchema.optional(),
      wide: WideSchema,
      // Boundary JSON validation runs before block parsing; keep the value
      // as-is.
      settings: z.custom<Json>((settings) => {
        return settings !== undefined;
      }),
      pageFilters: z
        .union([
          z.literal("none"),
          withOmittedUndefinedKeys(
            z.strictObject({ except: z.array(IdSchema) }),
          ),
        ])
        .optional(),
      ownFilters: z
        .array(FilterSchema)
        .refine(
          (filters) => {
            const ids = filters.map(prop("id"));
            return new Set(ids).size === filters.length;
          },
          { message: "Filter ids must be unique" },
        )
        .optional(),
      onSelect: withOmittedUndefinedKeys(
        z.strictObject({
          action: z.enum(DATA_PAGE_GADGET_SELECT_ACTIONS),
          targetId: z.string().optional(),
        }),
      ).optional(),
    }),
  );

const RAW_CELL = { id: IdSchema, blocks: z.array(z.unknown()).min(1) };

const ContainerShellSchema = withOmittedUndefinedKeys(
  z.strictObject({
    ...BLOCK_BASE,
    type: z.literal("container"),
    title: z.string().optional(),
    maxWidth: z.enum(DATA_PAGE_CONTAINER_MAX_WIDTHS).optional(),
    surface: z.enum(DATA_PAGE_CONTAINER_SURFACES),
    blocks: z.array(z.unknown()).min(1),
  }),
);

const RowShellSchema = withOmittedUndefinedKeys(
  z.strictObject({
    ...BLOCK_BASE,
    type: z.literal("row"),
    wide: WideSchema,
    columns: z
      .array(
        withOmittedUndefinedKeys(
          z.strictObject({ ...RAW_CELL, width: UnitsSchema }),
        ),
      )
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
  }),
);

const CanvasShellSchema = withOmittedUndefinedKeys(
  z.strictObject({
    ...BLOCK_BASE,
    type: z.literal("canvas"),
    height: PixelsSchema,
    wide: WideSchema,
    items: z.array(
      withOmittedUndefinedKeys(
        z.strictObject({
          ...RAW_CELL,
          x: PositionSchema,
          y: PositionSchema,
          width: UnitsSchema,
          height: PixelsSchema,
        }),
      ).refine(
        ({ x, width }) => {
          return x + width <= DATA_PAGE_WIDTH_UNITS;
        },
        { message: "A canvas item must fit the area's width" },
      ),
    ),
  }),
);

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
  return match(block)
    .with({ type: "container" }, (container) => {
      return place === "page"
        ? {
            ...container,
            blocks: container.blocks.map((child) => {
              return _readBlock({
                value: child,
                place: "page",
                depth: childDepth,
              });
            }),
          }
        : {
            ...container,
            blocks: _readCellBlocks({
              blocks: container.blocks,
              depth: childDepth,
            }),
          };
    })
    .with({ type: "row" }, (row) => {
      return {
        ...row,
        columns: _hydrateCells({ cells: row.columns, depth: childDepth }),
      };
    })
    .with({ type: "canvas" }, (canvas) => {
      return {
        ...canvas,
        items: _hydrateCells({ cells: canvas.items, depth: childDepth }),
      };
    })
    .with({ type: P.union(...DATA_PAGE_LEAF_BLOCK_TYPES) }, (leaf) => {
      return leaf;
    })
    .exhaustive();
}

function _readBlock(options: {
  value: unknown;
  place: BlockPlace;
  depth: number;
}): DataPageBlock {
  const { value, place, depth } = options;
  const unknownBlock: DataPageUnknownBlock = {
    type: "unknown",
    // Boundary JSON validation guarantees unknown blocks carry Json values.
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
    DataPageJson.hasBlockProto(value) ||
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
  if (DataPageJson.hasBlockProto(value)) {
    return ["Unrecognized key: __proto__"];
  }
  if (blockType === "list" && hasExcessiveListDepth(value)) {
    return ["list: Nested too deeply"];
  }
  return (schema.safeParse(value).error?.issues ?? []).map((issue) => {
    return `${issue.path.join(".")}: ${issue.message}`;
  });
}
