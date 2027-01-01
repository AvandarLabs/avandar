import type {
  DATA_PAGE_CONTAINER_MAX_WIDTHS,
  DATA_PAGE_CONTAINER_SURFACES,
  DATA_PAGE_GADGET_SELECT_ACTIONS,
  DATA_PAGE_MARK_TYPES,
  DATA_PAGE_STYLE_THEMES,
  DATA_PAGE_STYLE_TYPOGRAPHIES,
  DATA_PAGE_STYLE_WIDTHS,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.constants.ts";
import type { Json } from "$/types/database.types.ts";

/** One field a filter or a click can act on, in a dataset or a case type. */
export type DataPageFieldTarget =
  | { datasetId: string; columnName: string }

  /** `fieldId` is "case" for the case itself. */
  | { caseTypeId: string; fieldId: string };

/** Formatting on a run of text. */
export type DataPageMark =
  | { type: (typeof DATA_PAGE_MARK_TYPES)[number] }

  /** Only web and email addresses. */
  | { type: "link"; attrs: { href: string } };

/** A run of text or a line break inside a text block. */
export type DataPageInline =
  | { type: "text"; text: string; marks?: DataPageMark[] }
  | { type: "hardBreak" };

/** One entry of a list: its own line, then any lists nested under it. */
export type DataPageListItem = {
  content: DataPageInline[];

  /** What belongs here while it is empty. Never shown to readers. */
  hint?: string;
  lists?: DataPageList[];
};

/** A bulleted or numbered list. */
export type DataPageList = {
  ordered: boolean;

  /** The first number, for a numbered list that says so. */
  start?: number;
  items: DataPageListItem[];
};

/** What every block carries. */
type BlockBase = {
  /** Stays with the block for life. Comments, links and search point at it. */
  id: string;

  /** Extra space a person added above the block, in pixels. */
  spaceAbove?: number;
};

/** A picture file. `url` is only for pages converted from older ones. */
export type DataPagePicture = { fileId: string } | { url: string };

/** A cover or logo. A null picture is turned on and still to be filled. */
export type DataPageHeaderPicture = {
  picture: DataPagePicture | null;
  alt: string;
};

/** A block people type in, or a divider between them. */
export type DataPageTextBlock = BlockBase & {
  /** Absent means aligned to the edge reading begins at. */
  align?: "center" | "end";
} & (
    | { type: "paragraph"; content: DataPageInline[]; hint?: string }
    | {
        type: "heading";
        level: 1 | 2 | 3 | 4;
        content: DataPageInline[];
        hint?: string;
      }
    | {
        type: "quote";
        content: DataPageInline[];
        cite?: string;
        hint?: string;
      }
    | { type: "list"; list: DataPageList }
    | { type: "code"; code: string; language?: string }
    | { type: "divider" }
  );

/** A picture on the page. `width` and `height` are the file's own size. */
export type DataPageImageBlock = BlockBase & {
  type: "image";
  picture: DataPagePicture | null;
  alt: string;
  caption?: string;
  width?: number;
  height?: number;

  /** On a narrow page, as wide as a standard one. */
  wide?: true;
};

/** A control that filters gadgets, for the whole page or for one block. */
export type DataPageFilter = {
  id: string;
  label: string;
  targets: DataPageFieldTarget[];

  /** Never written into the page's address. */
  keepOutOfLinks?: true;
} & (
  | {
      mode: "select_single" | "select_multi";

      /** The values offered. Empty offers every value in the data. */
      options: string[];

      /** The values chosen when the page opens. Empty shows everything. */
      defaults: string[];
    }
  | { mode: "contains"; default: string }
  | { mode: "date_range"; start?: string; end?: string }
);

/** Fields that hold the same thing under different names. */
export type DataPageFieldLink = {
  id: string;

  /** `ignoreEnding` is text to leave out of a match, such as " County". */
  fields: Array<DataPageFieldTarget & { ignoreEnding?: string }>;
};

/** A chart, map, number, or any other gadget placed on the page. */
export type DataPageGadgetBlock = BlockBase & {
  type: "gadget";

  /** Which gadget draws it, such as `chart`. */
  kind: string;

  /** The title a person gave it. Absent means the gadget names itself. */
  name?: string;
  hideName?: true;

  /** In pixels. Absent means the gadget's usual height. */
  height?: number;
  wide?: true;

  /** Stored as given. The gadget checks it, not the page. */
  settings: Json;

  /** Which page filters it ignores. Absent means it follows all of them. */
  pageFilters?: "none" | { except: string[] };

  /** Filters for this block only. */
  ownFilters?: DataPageFilter[];

  /** What clicking part of it does. Absent means filter this page. */
  onSelect?: {
    action: (typeof DATA_PAGE_GADGET_SELECT_ACTIONS)[number];
    targetId?: string;
  };
};

/** What every titled or tinted box around other blocks has. */
type ContainerBase = BlockBase & {
  type: "container";
  title?: string;
  maxWidth?: (typeof DATA_PAGE_CONTAINER_MAX_WIDTHS)[number];
  surface: (typeof DATA_PAGE_CONTAINER_SURFACES)[number];
};

/** A container directly on the page, which may hold rows and canvas areas. */
export type DataPageContainerBlock = ContainerBase & {
  blocks: DataPageBlock[];
};

/** A container in a column or on a canvas area. It holds no rows. */
export type DataPageCellContainerBlock = ContainerBase & {
  blocks: DataPageCellBlock[];
};

/** A block this version cannot read, kept as found and saved back as `raw`. */
export type DataPageUnknownBlock = { type: "unknown"; raw: Json };

/** A block that may also sit in a column or on a canvas area. */
export type DataPageCellBlock =
  | DataPageTextBlock
  | DataPageImageBlock
  | DataPageGadgetBlock
  | DataPageUnknownBlock
  | DataPageCellContainerBlock;

/** A stack of blocks: one column of a row, or one item on a canvas area. */
type Cell = { id: string; blocks: DataPageCellBlock[] };

/** One column. The widths of a row add up to 1200. */
export type DataPageColumn = Cell & { width: number };

/** Two or more columns side by side. */
export type DataPageRowBlock = BlockBase & {
  type: "row";
  wide?: true;
  columns: DataPageColumn[];
};

/**
 * Something placed freely on a canvas area. `x` and `width` are out of 1200
 * of the area's width, with `x` measured from the edge reading begins at, so
 * an item keeps its place at any width and mirrors in Arabic. `y` and
 * `height` are pixels.
 */
export type DataPageCanvasItem = Cell & {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** An area for free placement. Later items are drawn over earlier ones. */
export type DataPageCanvasBlock = BlockBase & {
  type: "canvas";
  height: number;
  wide?: true;
  items: DataPageCanvasItem[];
};

/** Anything that can sit directly on the page. */
export type DataPageBlock =
  | DataPageCellBlock
  | DataPageRowBlock
  | DataPageCanvasBlock
  | DataPageContainerBlock;

/** Blocks that follow each other, and the block that holds them, if any. */
export type DataPageBlockList = {
  parent: DataPageBlock | undefined;
  blocks: readonly DataPageBlock[];
};

/**
 * The top of the page. An absent part is turned off. An empty string or a
 * null picture is turned on and still to be filled.
 */
export type DataPageHeader = {
  title: string;
  hideTitle?: true;
  subtitle?: string;
  author?: string;
  date?: string;
  cover?: DataPageHeaderPicture;
  logo?: DataPageHeaderPicture;
};

/** Page-wide appearance. */
export type DataPageStyle = {
  width: (typeof DATA_PAGE_STYLE_WIDTHS)[number];
  theme: (typeof DATA_PAGE_STYLE_THEMES)[number];
  typography: (typeof DATA_PAGE_STYLE_TYPOGRAPHIES)[number];
};

/** A whole page, as the app works with it. */
export type DataPageDocumentT = {
  version: 1;
  header: DataPageHeader;
  style: DataPageStyle;
  filters: DataPageFilter[];
  fieldLinks: DataPageFieldLink[];
  blocks: DataPageBlock[];
};

/** What reading a stored page found. Only a `ready` page may be edited. */
export type DataPageReadResult =
  | { status: "ready"; document: DataPageDocumentT }

  /**
   * Saved by a newer app. `document` is a best effort to show, or undefined.
   * Saving it would lose what the newer app added.
   */
  | {
      status: "newer";
      version: number;
      document: DataPageDocumentT | undefined;
    }

  /** Each problem names a field and what is wrong with it, for logs. */
  | { status: "invalid"; problems: string[] };

/** A picture somewhere on a page, with the words that describe it. */
export type DataPagePlacedPicture = {
  place: "cover" | "logo" | "block";

  /** The image block that shows it, when `place` is "block". */
  blockId: string | undefined;
  picture: DataPagePicture;
  alt: string;
};
