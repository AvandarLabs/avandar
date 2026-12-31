import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type {
  AvaPageGenericData,
  AvaPageRootProps,
  PBlockPropsRegistry,
} from "@/views/DataPagesApp/AvaPage/AvaPage.types";

type StoredBlock = AvaPageGenericData["content"][number];

type BlockFixture<Type extends keyof PBlockPropsRegistry> = {
  type: Type;
  props: PBlockPropsRegistry[Type] & { id: string };
};

type RootProps = Omit<AvaPageRootProps, "schemaVersion">;
type StoredConfigFixture = {
  root: {
    props: Omit<RootProps, "theme" | "typography"> &
      Partial<Pick<RootProps, "theme" | "typography">> & {
        schemaVersion?: number;
      };
  };
  content: StoredBlock[];
};

type ChartFixture = {
  type: "DataViz";
  props: StoredBlock["props"];
};

type ChartOptions = {
  id?: string;
  version?: 0 | 1;
  prompt?: string;
  rawSql?: string;
  vizType?: string;
  vizConfig?: unknown;
  generations?: readonly unknown[];
  localFilters?: readonly unknown[];
  globalFilterSubscription?: PBlockPropsRegistry["DataViz"]["globalFilterSubscription"];
  columnBindings?: unknown;
  globalFilterTargets?: unknown;
};

/** Dataset ID used in the saved chart query so readers can identify its source. */
export const DATASET_ID = "00000000-0000-4000-8000-000000000001";

/** Sample saved chart query for the conversion and reader tests. */
export const SQL = `SELECT "month", sum("cases") AS "cases" FROM "${DATASET_ID}" GROUP BY 1`;

/** Saved map ID used to compare map references before and after conversion. */
export const MAP = "00000000-0000-4000-8000-000000000002" as AvaMap.Id;

/** A bar chart referencing query columns by name. */
export const UI_BAR = {
  vizType: "bar",
  xAxisKey: "month",
  series: [{ renderAs: "bar", key: "cases" }],
  layout: "group",
  withLegend: false,
} as const;

/** A bar chart referencing query columns by their persisted IDs. */
export const AVA_BAR = {
  ...UI_BAR,
  xAxisKey: "month-id",
  series: [{ renderAs: "bar", key: "cases-id" }],
} as const;

/** Bindings that connect the sample bar chart to its saved query. */
export const BINDINGS = {
  version: 1,
  scopeKey: "chart",
  sqlKey: SQL,
  columns: [
    { id: "month-id", name: "month", dataType: "varchar" },
    { id: "cases-id", name: "cases", dataType: "double" },
  ],
} as const;

/** Visible header and default styling for stored-page conversion fixtures. */
export const ROOT: RootProps = {
  title: "County cases",
  subtitle: "Monthly totals",
  author: "Public Health",
  publishedAt: "2026-02-01",
  horizontalPadding: "md",
  verticalPadding: "lg",
  containerMaxWidth: { unit: "%", value: 100 },
  theme: "default",
  typography: "system",
  isTitleHidden: false,
  isSubtitleHidden: false,
  isAuthorHidden: false,
  isPublishedAtHidden: false,
};

/** Builds stored Puck data for tests of a schema version or header setting. */
export function makeConfig(
  options: Readonly<{
    version: number | undefined;
    content: readonly StoredBlock[];
    root?: Readonly<Partial<RootProps>>;
  }>,
): StoredConfigFixture {
  const { version, content, root } = options;
  const { theme, typography, ...baseRoot } = ROOT;
  return {
    root: {
      props: {
        ...baseRoot,
        ...(version === undefined ? {} : { schemaVersion: version }),
        ...(version !== undefined && version >= 3 ? { theme, typography } : {}),
        ...root,
      },
    },
    content: [...content],
  };
}

/** Builds a saved heading for tests of block conversion. */
export function makeHeading(
  props: Readonly<Partial<BlockFixture<"HeadingBlock">["props"]>> = {},
): BlockFixture<"HeadingBlock"> {
  return {
    type: "HeadingBlock",
    props: {
      id: "heading",
      align: "left",
      level: 2,
      text: "Summary",
      ...props,
    },
  };
}

/** Builds a saved paragraph for testing text or a populated layout slot. */
export function makeParagraph(
  props: Readonly<Partial<BlockFixture<"ParagraphBlock">["props"]>> = {},
): BlockFixture<"ParagraphBlock"> {
  return {
    type: "ParagraphBlock",
    props: {
      id: "paragraph",
      align: "left",
      text: "Cases fell in March.",
      ...props,
    },
  };
}

/** Builds a saved quote for testing the text and its attribution. */
export function makeQuote(
  props: Readonly<Partial<BlockFixture<"QuoteBlock">["props"]>> = {},
): BlockFixture<"QuoteBlock"> {
  return {
    type: "QuoteBlock",
    props: {
      id: "quote",
      quote: "Rates vary by county.",
      cite: "Annual report",
      ...props,
    },
  };
}

/** Builds a saved list for testing list item conversion. */
export function makeList(
  props: Readonly<Partial<BlockFixture<"ListBlock">["props"]>> = {},
): BlockFixture<"ListBlock"> {
  return {
    type: "ListBlock",
    props: {
      id: "list",
      type: "ordered",
      items: [{ text: "Collect reports" }, { text: "Compare totals" }],
      ...props,
    },
  };
}

/** Builds a saved code block for testing code and language conversion. */
export function makeCode(
  props: Readonly<Partial<BlockFixture<"CodeBlock">["props"]>> = {},
): BlockFixture<"CodeBlock"> {
  return {
    type: "CodeBlock",
    props: {
      id: "code",
      code: "SELECT count(*) FROM cases",
      language: "sql",
      ...props,
    },
  };
}

/** Builds a saved divider for testing its position among other blocks. */
export function makeDivider(
  props: Readonly<Partial<BlockFixture<"DividerBlock">["props"]>> = {},
): BlockFixture<"DividerBlock"> {
  return { type: "DividerBlock", props: { id: "divider", ...props } };
}

/** Builds a saved picture for testing its address and descriptive text. */
export function makeFigure(
  props: Readonly<Partial<BlockFixture<"FigureBlock">["props"]>> = {},
): BlockFixture<"FigureBlock"> {
  return {
    type: "FigureBlock",
    props: {
      id: "figure",
      src: "https://example.org/county-map.png",
      alt: "Map of counties",
      caption: "Reporting counties",
      ...props,
    },
  };
}

/** Builds a saved callout for testing its tone, title, and text. */
export function makeCallout(
  props: Readonly<Partial<BlockFixture<"CalloutBlock">["props"]>> = {},
): BlockFixture<"CalloutBlock"> {
  return {
    type: "CalloutBlock",
    props: {
      id: "callout",
      tone: "info",
      title: "Provisional counts",
      body: "March totals may change.",
      ...props,
    },
  };
}

/** Builds a saved card with overridable content for testing nested conversion. */
export function makeCard(
  props: Readonly<Partial<BlockFixture<"Card">["props"]>> = {},
): BlockFixture<"Card"> {
  return {
    type: "Card",
    props: {
      id: "card",
      title: "Case totals",
      content: [makeParagraph({ id: "card-paragraph" })],
      ...props,
    },
  };
}

/** Builds a saved section for testing its content, width, and padding. */
export function makeSection(
  props: Readonly<Partial<BlockFixture<"Section">["props"]>> = {},
): BlockFixture<"Section"> {
  return {
    type: "Section",
    props: {
      id: "section",
      content: [makeParagraph({ id: "section-paragraph" })],
      background: "subtle",
      maxWidth: "normal",
      padding: "md",
      ...props,
    },
  };
}

/** Builds saved columns with overridable content, including unused slots. */
export function makeColumns(
  props: Readonly<Partial<BlockFixture<"Columns">["props"]>> = {},
): BlockFixture<"Columns"> {
  return {
    type: "Columns",
    props: {
      id: "columns",
      collapseAt: "sm",
      gap: "md",
      numColumns: 2,
      leftSpan: 1,
      rightSpan: 1,
      col1: [makeParagraph({ id: "column-first" })],
      col2: [makeParagraph({ id: "column-second" })],
      col3: [],
      col4: [],
      col5: [],
      col6: [],
      col7: [],
      col8: [],
      col9: [],
      col10: [],
      col11: [],
      col12: [],
      ...props,
    },
  };
}

/** Builds a saved grid for testing rows, cells, and unused slots. */
export function makeGrid(
  props: Readonly<Partial<BlockFixture<"Grid">["props"]>> = {},
): BlockFixture<"Grid"> {
  return {
    type: "Grid",
    props: {
      id: "grid",
      numRows: 2,
      numColumns: 2,
      gap: "md",
      r1c1: [makeParagraph({ id: "grid-first" })],
      r1c2: [makeParagraph({ id: "grid-second" })],
      r2c1: [makeParagraph({ id: "grid-third" })],
      r2c2: [makeParagraph({ id: "grid-fourth" })],
      ...props,
    },
  };
}

/** Builds a saved sidebar layout for testing widths and reading order. */
export function makeSidebarLayout(
  props: Readonly<Partial<BlockFixture<"SidebarLayout">["props"]>> = {},
): BlockFixture<"SidebarLayout"> {
  return {
    type: "SidebarLayout",
    props: {
      id: "sidebar-layout",
      sidebarPosition: "left",
      sidebarSpan: 4,
      collapseAt: "sm",
      gap: "md",
      sidebar: [makeParagraph({ id: "sidebar-aside" })],
      main: [makeParagraph({ id: "sidebar-main" })],
      ...props,
    },
  };
}

/** Builds a saved map for testing its reference and render settings. */
export function makeMap(
  props: Readonly<Partial<BlockFixture<"Map">["props"]>> = {},
): BlockFixture<"Map"> {
  return {
    type: "Map",
    props: {
      id: "map",
      mapId: MAP,
      view: { type: "saved" },
      showLegend: true,
      isInteractive: true,
      heightPx: 480,
      ...props,
    },
  };
}

/** Builds a saved embed for testing its address, title, and height. */
export function makeEmbed(
  props: Readonly<Partial<BlockFixture<"EmbedBlock">["props"]>> = {},
): BlockFixture<"EmbedBlock"> {
  return {
    type: "EmbedBlock",
    props: {
      id: "embed",
      url: "https://example.org/report",
      title: "Vaccines by age",
      height: 480,
      ...props,
    },
  };
}

/** Builds a saved table for testing CSV input and its header setting. */
export function makeTable(
  props: Readonly<Partial<BlockFixture<"TableBlock">["props"]>> = {},
): BlockFixture<"TableBlock"> {
  return {
    type: "TableBlock",
    props: {
      id: "table",
      data: "County,Cases\nKern,12",
      delimiter: "comma",
      hasHeader: true,
      ...props,
    },
  };
}

/** Builds a saved filter for testing its field, options, and initial value. */
export function makeFilter(
  props: Readonly<Partial<BlockFixture<"Filter">["props"]>> = {},
): BlockFixture<"Filter"> {
  return {
    type: "Filter",
    props: {
      id: "filter",
      filterId: "county",
      columnName: "county",
      label: "County",
      mode: "select_single",
      optionsRaw: "Kern,Marin",
      defaultValue: "Kern",
      ...props,
    },
  };
}

/** Builds a chart with named or persisted ID bindings for conversion tests. */
export function makeChart(options: Readonly<ChartOptions> = {}): ChartFixture {
  const {
    id = "chart",
    version = 1,
    prompt = "Cases by month",
    rawSql = SQL,
    vizType = "bar",
    vizConfig = version === 1 ? AVA_BAR : UI_BAR,
    generations = [],
    localFilters = [],
    globalFilterSubscription = { mode: "all", subscribedFilterIds: [] },
    columnBindings = { ...BINDINGS, scopeKey: id, sqlKey: rawSql },
    globalFilterTargets = {},
  } = options;
  return {
    type: "DataViz",
    props: {
      id,
      nlQuery: { prompt, rawSql, generations },
      vizType,
      vizConfig,
      localFilters,
      globalFilterSubscription,
      columnBindingVersion: version,
      ...(version === 1 ? { columnBindings, globalFilterTargets } : {}),
    },
  };
}

function _makeOldChart(
  options: Readonly<{ id: string; version: number | undefined }>,
): ChartFixture {
  const { id, version } = options;
  const prompt = "Cases by month";
  const nlQuery = { prompt, rawSql: SQL, generations: [] };
  switch (version) {
    case undefined:
      return {
        type: "DataViz",
        props: {
          id,
          prompt,
          sql: SQL,
          generateSqlRequestId: "",
          sqlError: "",
          sqlGeneratedFromPrompt: SQL,
        },
      };
    case 1:
      return { type: "DataViz", props: { id, nlQuery } };
    case 2:
      return {
        type: "DataViz",
        props: {
          id,
          nlQuery,
          vizType: "line",
          vizConfig: {
            vizType: "line",
            xAxisKey: "month",
            yAxisKey: "cases",
            curveType: "linear",
            withLegend: false,
          },
        },
      };
    case 3:
      return {
        type: "DataViz",
        props: { id, nlQuery, vizType: "bar", vizConfig: UI_BAR },
      };
    case 4:
      return {
        type: "DataViz",
        props: {
          id,
          nlQuery,
          vizType: "bar",
          vizConfig: UI_BAR,
          localFilters: [],
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
        },
      };
    default:
      return makeChart({ id });
  }
}

/** An unversioned chart for testing upgrades from the first saved form. */
export const V0_CHART = _makeOldChart({ id: "nested", version: undefined });

/** A version 2 line chart for testing migration of its single series. */
export const V2_LINE = _makeOldChart({ id: "nested", version: 2 });

/** A version 3 chart for testing the addition of chart filters and bindings. */
export const V3_CHART = _makeOldChart({ id: "nested", version: 3 });

/** Builds a page with a top-level chart and one in a column at the given version. */
export function makeOldPage(version: number | undefined): StoredConfigFixture {
  return makeConfig({
    version,
    content: [
      _makeOldChart({ id: "top", version }),
      makeColumns({
        col1: [_makeOldChart({ id: "nested", version })],
        col2: [],
      }),
    ],
  });
}

/** Gives table-driven conversion tests one realistic instance of each block. */
export const ALL_BLOCKS = {
  Card: makeCard(),
  CalloutBlock: makeCallout(),
  Columns: makeColumns(),
  CodeBlock: makeCode(),
  DataViz: makeChart(),
  DividerBlock: makeDivider(),
  EmbedBlock: makeEmbed(),
  FigureBlock: makeFigure(),
  Filter: makeFilter(),
  Grid: makeGrid(),
  HeadingBlock: makeHeading(),
  ListBlock: makeList(),
  Map: makeMap(),
  ParagraphBlock: makeParagraph(),
  QuoteBlock: makeQuote(),
  Section: makeSection(),
  SidebarLayout: makeSidebarLayout(),
  TableBlock: makeTable(),
} satisfies { [Type in keyof PBlockPropsRegistry]: StoredBlock & { type: Type } };
