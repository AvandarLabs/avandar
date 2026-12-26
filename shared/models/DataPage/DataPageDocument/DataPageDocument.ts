/* oxlint-disable typescript/no-namespace */
import { z } from "zod";
import {
  DATA_PAGE_WIDTH_UNITS,
  getStoredBlockProblems,
  hasOwnProto,
  PageBlockSchema,
} from "$/models/DataPage/DataPageDocument/DataPageBlockSchema.ts";
import {
  FieldLinkSchema,
  FilterSchema,
  NewerFieldLinkSchema,
  NewerFilterSchema,
  PictureSchema,
} from "$/models/DataPage/DataPageDocument/DataPageFieldSchemas.ts";
import {
  filterAllBlocks,
  getAllBlocks,
  getPlacedPictures,
  makeBlankParagraph,
  mapAllBlocks,
} from "$/models/DataPage/DataPageDocument/DataPageTree.ts";
import type {
  DataPageBlock,
  DataPageCanvasBlock,
  DataPageCanvasItem,
  DataPageCellBlock,
  DataPageCellContainerBlock,
  DataPageColumn,
  DataPageContainerBlock,
  DataPageDocumentT,
  DataPageFieldLink,
  DataPageFieldTarget,
  DataPageFilter,
  DataPageGadgetBlock,
  DataPageHeader,
  DataPageHeaderPicture,
  DataPageImageBlock,
  DataPageInline,
  DataPageList,
  DataPageListItem,
  DataPageMark,
  DataPagePicture,
  DataPagePlacedPicture,
  DataPageReadResult,
  DataPageRowBlock,
  DataPageStyle,
  DataPageTextBlock,
  DataPageUnknownBlock,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";
import type { Json } from "$/types/database.types.ts";

const DATA_PAGE_VERSION = 1 as const;

type ReadOptions = {
  /** Whether this version can draw a gadget. Without it, every one is. */
  isGadgetReadable?: (gadget: Readonly<DataPageGadgetBlock>) => boolean;
};

/** An id that can clash with another one on the page. */
function _getOwnIds(block: DataPageBlock): string[] {
  switch (block.type) {
    case "unknown": {
      const { raw } = block;
      const id =
        typeof raw === "object" && raw !== null && "id" in raw
          ? raw.id
          : undefined;
      return typeof id === "string" ? [id] : [];
    }
    case "row":
      return [block.id, ..._getIds(block.columns)];
    case "canvas":
      return [block.id, ..._getIds(block.items)];
    default:
      return [block.id];
  }
}

function _getIds(items: ReadonlyArray<{ id: string }>): string[] {
  return items.map(({ id }) => {
    return id;
  });
}

function _getRepeatedIds(ids: readonly string[]): string[] {
  const seenIds = new Set<string>();
  return ids.filter((id) => {
    const isRepeated = seenIds.has(id);
    seenIds.add(id);
    return isRepeated;
  });
}

/**
 * Builds the rules for a whole page. A page of this version uses strict
 * objects. For a newer page, plain ones leave out what is not known here.
 */
function _createDocumentSchema(
  createObject: typeof z.strictObject | typeof z.object,
): z.ZodType<DataPageDocumentT> {
  const headerPicture = createObject({
    picture: PictureSchema.nullable(),
    alt: z.string(),
  }).optional();
  return createObject({
    version: z.literal(DATA_PAGE_VERSION),
    header: createObject({
      title: z.string(),
      hideTitle: z.literal(true).optional(),
      subtitle: z.string().optional(),
      author: z.string().optional(),
      date: z.string().optional(),
      cover: headerPicture,
      logo: headerPicture,
    }),
    style: createObject({
      width: z.enum(["narrow", "standard", "full"]),
      theme: z.enum([
        "default",
        "ocean",
        "forest",
        "rose",
        "amber",
        "graphite",
      ]),
      typography: z.enum(["system", "serif", "mono"]),
    }),
    filters: z.array(FilterSchema),
    fieldLinks: z.array(FieldLinkSchema),
    blocks: z.array(PageBlockSchema).min(1),
  }).superRefine(({ blocks, filters, fieldLinks }, context) => {
    [
      ..._getRepeatedIds(getAllBlocks(blocks).flatMap(_getOwnIds)),
      ..._getRepeatedIds(_getIds(filters)),
      ..._getRepeatedIds(_getIds(fieldLinks)),
    ].forEach((id) => {
      context.addIssue({ code: "custom", message: `Id ${id} is repeated` });
    });
  });
}

const DocumentSchema = _createDocumentSchema(z.strictObject);
const NewerDocumentSchema = _createDocumentSchema(z.object);

/** Checks block input once before the reader preserves unknown values. */
function _isJson(value: unknown, ancestors = new Set<object>()): boolean {
  if (
    value === null || typeof value === "string" || typeof value === "boolean"
  ) {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (typeof value !== "object" || ancestors.has(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  if (
    !Array.isArray(value) && prototype !== null &&
    (Object.getPrototypeOf(prototype) !== null ||
      !Object.hasOwn(prototype, "constructor") ||
      prototype.constructor?.name !== "Object")
  ) {
    return false;
  }
  ancestors.add(value);
  const valid = Array.isArray(value)
    ? Reflect.ownKeys(value).every((key) => {
        if (key === "length") {
          return true;
        }
        if (typeof key !== "string") {
          return false;
        }
        const index = Number(key);
        return Number.isInteger(index) && index >= 0 && index < value.length &&
          String(index) === key;
      }) && Array.from({ length: value.length }, (_, index) => {
        return Object.hasOwn(value, index) && _isJson(value[index], ancestors);
      }).every(Boolean)
    : Reflect.ownKeys(value).every((key) => {
        return typeof key === "string" &&
          _isJson((value as Record<string, unknown>)[key], ancestors);
      });
  ancestors.delete(value);
  return valid;
}

/** Retains independently readable metadata for a read-only newer page. */
function _getNewerSource(
  json: Record<string, unknown>,
): Record<string, unknown> {
  const header = json.header;
  const headerSchema = z.object({
    title: z.string(),
    hideTitle: z.literal(true).optional().catch(undefined),
    subtitle: z.string().optional().catch(undefined),
    author: z.string().optional().catch(undefined),
    date: z.string().optional().catch(undefined),
    cover: z.object({ picture: PictureSchema.nullable(), alt: z.string() })
      .optional().catch(undefined),
    logo: z.object({ picture: PictureSchema.nullable(), alt: z.string() })
      .optional().catch(undefined),
  });
  const validEntries = <T extends { id: string }>(
    value: unknown,
    schema: z.ZodType<T>,
  ): T[] => {
    const ids = new Set<string>();
    return Array.isArray(value) ? value.flatMap((entry) => {
      const result = schema.safeParse(entry);
      if (!result.success || ids.has(result.data.id)) {
        return [];
      }
      ids.add(result.data.id);
      return [result.data];
    }) : [];
  };
  return {
    ...json,
    version: DATA_PAGE_VERSION,
    header: headerSchema.safeParse(header).data ?? header,
    filters: validEntries(json.filters, NewerFilterSchema),
    fieldLinks: validEntries(json.fieldLinks, NewerFieldLinkSchema),
  };
}

/** Keeps gadgets this version cannot draw as they were found. */
function _lockUnreadableGadgets(
  options: ReadOptions & { document: DataPageDocumentT },
): DataPageDocumentT {
  const { document, isGadgetReadable } = options;
  return isGadgetReadable
    ? {
        ...document,
        blocks: mapAllBlocks(document.blocks, (block) => {
          return block.type !== "gadget" || isGadgetReadable(block)
            ? block
            : { type: "unknown", raw: block as Json };
        }),
      }
    : document;
}

function _fromJson(
  json: unknown,
  options: Readonly<ReadOptions> = {},
): DataPageReadResult {
  const version =
    typeof json === "object" && json !== null && "version" in json
      ? json.version
      : undefined;
  const blocks =
    typeof json === "object" && json !== null && "blocks" in json
      ? json.blocks
      : undefined;
  const hasJsonBlocks = _isJson(blocks);
  if (typeof version === "number" && version > DATA_PAGE_VERSION) {
    const { data } = hasJsonBlocks
      ? NewerDocumentSchema.safeParse(
          _getNewerSource(json as Record<string, unknown>),
        )
      : { data: undefined };
    return {
      status: "newer",
      version,
      document: data
        ? _lockUnreadableGadgets({ ...options, document: data })
        : undefined,
    };
  }
  if (!hasJsonBlocks) {
    return {
      status: "invalid",
      problems: ["blocks: must contain only JSON values"],
    };
  }
  if (typeof json === "object" && json !== null) {
    const fields = json as Record<string, unknown>;
    if (Object.hasOwn(json, "__proto__") ||
        [fields.header, fields.style, fields.filters, fields.fieldLinks].some((field) => hasOwnProto(field))) {
      return { status: "invalid", problems: ["Unrecognized key: __proto__"] };
    }
  }
  const result = DocumentSchema.safeParse(json);
  return result.success
    ? {
        status: "ready",
        document: _lockUnreadableGadgets({ ...options, document: result.data }),
      }
    : {
        status: "invalid",
        problems: result.error.issues.map(({ path, message }) => {
          return `${path.join(".")}: ${message}`;
        }),
      };
}

/** Puts blocks back in their stored form, unknown ones as found. */
function _blocksToJson(blocks: readonly DataPageBlock[]): Json[] {
  const cellToJson = (cell: DataPageColumn | DataPageCanvasItem): Json => {
    return { ...cell, blocks: _blocksToJson(cell.blocks) };
  };
  return blocks.map((block): Json => {
    switch (block.type) {
      case "unknown":
        return block.raw;
      case "container":
        return { ...block, blocks: _blocksToJson(block.blocks) } as Json;
      case "row":
        return { ...block, columns: block.columns.map(cellToJson) };
      case "canvas":
        return { ...block, items: block.items.map(cellToJson) };
      default:
        return block as Json;
    }
  });
}

function _toJson(document: Readonly<DataPageDocumentT>): Json {
  return { ...document, blocks: _blocksToJson(document.blocks) } as Json;
}

function _getStorageProblems(document: Readonly<DataPageDocumentT>): string[] {
  const result = _fromJson(_toJson(document));
  if (result.status !== "ready") {
    return result.status === "invalid"
      ? result.problems
      : [`Version ${result.version} is newer`];
  }
  const readIds = new Set(
    getAllBlocks(result.document.blocks).flatMap((block) => {
      return block.type === "unknown" ? [] : [block.id];
    }),
  );
  return getAllBlocks(document.blocks).flatMap((block) => {
    if (block.type === "unknown" || readIds.has(block.id)) {
      return [];
    }
    const problems = getStoredBlockProblems(_blocksToJson([block])[0]);
    return problems.length > 0
      ? problems.map((problem) => {
          return `Block ${block.id}: ${problem}`;
        })
      : [`Block ${block.id}: a ${block.type} cannot go here`];
  });
}

/**
 * The stored form of a data page: text, gadgets, pictures, rows, and canvas
 * areas, described without reference to any editor. Anything that saves,
 * reads, publishes, or searches a page works with this, and an editor
 * converts to and from it.
 */
export const DataPageDocument = {
  /** The version of the format this build reads and writes. */
  VERSION: DATA_PAGE_VERSION,

  /** How many parts a row or canvas area's width is divided into. */
  WIDTH_UNITS: DATA_PAGE_WIDTH_UNITS,

  /** A page with no title and one blank paragraph to type in. */
  makeEmpty: (): DataPageDocumentT => {
    return {
      version: DATA_PAGE_VERSION,
      header: { title: "" },
      style: { width: "standard", theme: "default", typography: "system" },
      filters: [],
      fieldLinks: [],
      blocks: [makeBlankParagraph()],
    };
  },

  /**
   * Reads a stored page. A block that this version does not know, or whose
   * fields do not fit, is kept as `unknown`. Pass `isGadgetReadable` to keep
   * gadgets this version cannot draw the same way.
   */
  fromJson: _fromJson,

  /** The JSON to store for a page. Unknown blocks go back as found. */
  toJson: _toJson,

  /**
   * Why a page would not read back the way it is now, for logs. Check it
   * before saving: reading never fails on a bad block, it locks it, so a
   * mistake would otherwise only show the next time the page opens.
   */
  getStorageProblems: _getStorageProblems,

  /**
   * Every block on a page, including those in rows, containers, and canvas
   * areas. Each comes before what it holds.
   */
  getBlocks: (document: Readonly<DataPageDocumentT>): DataPageBlock[] => {
    return getAllBlocks(document.blocks);
  },

  /**
   * Every id a block on the page may not use: those of blocks, columns, and
   * canvas items, and of blocks this version cannot read.
   */
  getIds: (document: Readonly<DataPageDocumentT>): string[] => {
    return getAllBlocks(document.blocks).flatMap(_getOwnIds);
  },

  /** Every gadget on a page, wherever it sits. */
  getGadgetBlocks: (
    document: Readonly<DataPageDocumentT>,
  ): DataPageGadgetBlock[] => {
    return getAllBlocks(document.blocks).filter((block) => {
      return block.type === "gadget";
    });
  },

  /** Every picture on a page: the cover, the logo, then image blocks. */
  getPictures: getPlacedPictures,

  /**
   * The same page with each block replaced, for example to give gadgets
   * their published settings. Inner blocks go first. `update` must return a
   * block that can sit where the old one was.
   */
  mapBlocks: (
    document: Readonly<DataPageDocumentT>,
    update: (block: DataPageBlock) => DataPageBlock,
  ): DataPageDocumentT => {
    return { ...document, blocks: mapAllBlocks(document.blocks, update) };
  },

  /**
   * The page without some of its blocks, for example without empty spots.
   * A column, canvas item, or container left empty goes too, the columns
   * that stay fill the row, and a row of one becomes plain blocks.
   */
  filterBlocks: (
    document: Readonly<DataPageDocumentT>,
    isKept: (block: DataPageBlock) => boolean,
  ): DataPageDocumentT => {
    const blocks = filterAllBlocks(document.blocks, isKept);
    return {
      ...document,
      blocks: blocks.length > 0 ? blocks : [makeBlankParagraph()],
    };
  },
};

/** A data page and the parts it is made of. */
export namespace DataPageDocument {
  /** A whole page. */
  export type T = DataPageDocumentT;
  /** What reading a stored page found. */
  export type ReadResult = DataPageReadResult;
  /** The top of the page. */
  export type Header = DataPageHeader;
  /** A cover or logo. */
  export type HeaderPicture = DataPageHeaderPicture;
  /** Page-wide appearance. */
  export type Style = DataPageStyle;
  /** A control that filters gadgets. */
  export type Filter = DataPageFilter;
  /** One field a filter or a click can act on. */
  export type FieldTarget = DataPageFieldTarget;
  /** Fields that hold the same thing under different names. */
  export type FieldLink = DataPageFieldLink;
  /** Anything that can sit directly on the page. */
  export type Block = DataPageBlock;
  /** A block that may also sit in a column or on a canvas area. */
  export type CellBlock = DataPageCellBlock;
  /** A block people type in, or a divider. */
  export type TextBlock = DataPageTextBlock;
  /** A picture on the page. */
  export type ImageBlock = DataPageImageBlock;
  /** A chart, map, number, or other gadget. */
  export type GadgetBlock = DataPageGadgetBlock;
  /** A container directly on the page. */
  export type ContainerBlock = DataPageContainerBlock;
  /** A container in a column or on a canvas area. */
  export type CellContainerBlock = DataPageCellContainerBlock;
  /** A block this version cannot read, kept as found. */
  export type UnknownBlock = DataPageUnknownBlock;
  /** Columns side by side. */
  export type RowBlock = DataPageRowBlock;
  /** One column of a row. */
  export type Column = DataPageColumn;
  /** An area for free placement. */
  export type CanvasBlock = DataPageCanvasBlock;
  /** Something placed on a canvas area. */
  export type CanvasItem = DataPageCanvasItem;
  /** A run of text or a line break. */
  export type Inline = DataPageInline;
  /** Formatting on a run of text. */
  export type Mark = DataPageMark;
  /** A bulleted or numbered list. */
  export type List = DataPageList;
  /** One entry of a list. */
  export type ListItem = DataPageListItem;
  /** A picture file. */
  export type Picture = DataPagePicture;
  /** A picture and where it is on the page. */
  export type PlacedPicture = DataPagePlacedPicture;
}
