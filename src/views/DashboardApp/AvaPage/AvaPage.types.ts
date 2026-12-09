import type { CURRENT_SCHEMA_VERSION } from "@/views/DashboardApp/AvaPage/migrations/config";
import type { Props as DataVizPBlockProps } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { Props as FilterPBlockProps } from "@/views/DashboardApp/AvaPage/pblocks/FilterPBlock/FilterPBlock";
import type { Props as MapPBlockProps } from "@/views/DashboardApp/AvaPage/pblocks/MapPBlock/MapPBlock";
import type {
  CustomFieldRender,
  Config as PuckConfig,
  Data as PuckData,
} from "@puckeditor/core";
import type { ReactNode } from "react";
import type { Simplify } from "type-fest";

/** Public type for slot renderer. */
export type SlotRenderer = (options?: unknown) => ReactNode;

/** Inputs accepted by heading block. */
export type HeadingBlockProps = {
  align: "left" | "center" | "right";
  level: 1 | 2 | 3 | 4;
  text: string;
};

/** Inputs accepted by paragraph block. */
export type ParagraphBlockProps = {
  align: "left" | "center" | "right";
  text: string;
};

/** Inputs accepted by quote block. */
export type QuoteBlockProps = {
  cite: string;
  quote: string;
};

/** Inputs accepted by divider block. */
export type DividerBlockProps = {
  /** Reserved so the props shape matches Puck's `WithId<Props>` expectation. */
  _empty?: never;
};

/** Inputs accepted by figure block. */
export type FigureBlockProps = {
  alt: string;
  caption: string;
  src: string;
};

/** Inputs accepted by callout block. */
export type CalloutBlockProps = {
  body: string;
  title: string;
  tone: "info" | "warning" | "neutral";
};

/** Inputs accepted by list block. */
export type ListBlockProps = {
  items: ReadonlyArray<{ text: string }>;
  type: "ordered" | "unordered";
};

/** Inputs accepted by code block. */
export type CodeBlockProps = {
  code: string;
  language: string;
};

/** Inputs accepted by embed block. */
export type EmbedBlockProps = {
  height: number;
  title: string;
  url: string;
};

/** Inputs accepted by table block. */
export type TableBlockProps = {
  data: string;
  delimiter: "comma" | "tab" | "pipe";
  hasHeader: boolean;
};

/** Inputs accepted by section. */
export type SectionProps = {
  background: "none" | "subtle";
  content: unknown;
  maxWidth: "narrow" | "normal" | "wide" | "full";
  padding: "sm" | "md" | "lg";
};

/** Inputs accepted by columns. */
export type ColumnsProps = {
  collapseAt: "sm" | "md" | "lg";
  col1: unknown;
  col10: unknown;
  col11: unknown;
  col12: unknown;
  col2: unknown;
  col3: unknown;
  col4: unknown;
  col5: unknown;
  col6: unknown;
  col7: unknown;
  col8: unknown;
  col9: unknown;
  gap: "xs" | "sm" | "md" | "lg";
  leftSpan?: number;
  numColumns: number;
  rightSpan?: number;
};

/** Inputs accepted by sidebar layout. */
export type SidebarLayoutProps = {
  collapseAt: "sm" | "md" | "lg";
  gap: "xs" | "sm" | "md" | "lg";
  main: unknown;
  sidebar: unknown;
  sidebarPosition: "left" | "right";
  sidebarSpan: number;
};

/** Inputs accepted by grid. */
export type GridProps = {
  gap: "xs" | "sm" | "md" | "lg";
  numColumns: number;
  numRows: number;
} & Record<`r${number}c${number}`, unknown>;

/** Inputs accepted by card. */
export type CardProps = {
  content: unknown;
  title: string;
};

/** Public type for root padding. */
export type RootPadding = "none" | "xs" | "sm" | "md" | "lg" | "xl";

/** Public type for ava page root width unit. */
export type AvaPageRootWidthUnit = "%" | "px";

/** Built-in dashboard themes. Each maps to a Mantine color + accent shade. */
export type AvaPageThemeName =
  | "default"
  | "ocean"
  | "forest"
  | "rose"
  | "amber"
  | "graphite";

/** Built-in dashboard typography presets. */
export type AvaPageTypographyName = "system" | "serif" | "mono";

/** Inputs accepted by ava page root. */
export type AvaPageRootProps = {
  author: string;
  publishedAt: string;
  subtitle: string;
  title: string;
  horizontalPadding: RootPadding;
  verticalPadding: RootPadding;
  /**
   * Root container width control. If unit is "%", we apply a percentage width
   * (centered). If unit is "px", we apply a max-width in pixels (centered).
   */
  containerMaxWidth: {
    unit: AvaPageRootWidthUnit;
    value: number;
  };
  /** Visual theme. Drives accent color + heading color. */
  theme: AvaPageThemeName;
  /** Typography preset. Drives body + heading font family. */
  typography: AvaPageTypographyName;
  isAuthorHidden: boolean;
  isPublishedAtHidden: boolean;
  isSubtitleHidden: boolean;
  isTitleHidden: boolean;
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
};

/** Public type for p block props registry. */
export type PBlockPropsRegistry = {
  Card: CardProps;
  CalloutBlock: CalloutBlockProps;
  Columns: ColumnsProps;
  CodeBlock: CodeBlockProps;
  DataViz: DataVizPBlockProps;
  DividerBlock: DividerBlockProps;
  EmbedBlock: EmbedBlockProps;
  FigureBlock: FigureBlockProps;
  Filter: FilterPBlockProps;
  Grid: GridProps;
  HeadingBlock: HeadingBlockProps;
  ListBlock: ListBlockProps;
  Map: MapPBlockProps;
  ParagraphBlock: ParagraphBlockProps;
  QuoteBlock: QuoteBlockProps;
  Section: SectionProps;
  SidebarLayout: SidebarLayoutProps;
  TableBlock: TableBlockProps;
};

/** Public type for ava page data. */
export type AvaPageData = Simplify<
  PuckData<PBlockPropsRegistry, AvaPageRootProps>
>;
/** Public type for ava page config. */
export type AvaPageConfig = PuckConfig<PBlockPropsRegistry>;

/**
 * The foundational base data type for an Ava Page, as expected by the Puck
 * editor library. No matter how old or new the schema version is, it will
 * always have, at minimum, this structure and base props.
 */
export type AvaPageGenericData = {
  root: {
    props?: {
      title: string;
      schemaVersion?: number | undefined;
      [key: string]: unknown;
    };
  };
  content: Array<{
    type: string;
    props: {
      id: string;
      [key: string]: unknown;
    };
  }>;
};

/** Inputs accepted by ava page field. */
export type AvaPageFieldProps<Value> = Parameters<CustomFieldRender<Value>>[0];

/**
 * The grouped types for an Ava Page. This is useful only in migration modules
 * to keep imports cleaner. If you're not writing migration code, you should
 * import the individual types directly instead.
 */
export type AvaPageTypes = {
  Data: AvaPageData;
  RootProps: AvaPageRootProps;
  PBlockPropsRegistry: PBlockPropsRegistry;
};
