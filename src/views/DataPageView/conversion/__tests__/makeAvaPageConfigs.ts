import {
  makeHeading,
  makeGrid,
  makeSidebarLayout,
  makeParagraph,
  makeQuote,
  makeList,
  makeCode,
  makeDivider,
  makeFigure,
  makeCallout,
  makeCard,
  makeSection,
  makeColumns,
} from "./makeTextAndLayoutFixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type {
  AvaPageGenericData,
  AvaPageRootProps,
  PBlockPropsRegistry,
} from "@/views/DataPagesApp/AvaPage/AvaPage.types";

export {
  makeHeading,
  makeGrid,
  makeSidebarLayout,
  makeParagraph,
  makeQuote,
  makeList,
  makeCode,
  makeDivider,
  makeFigure,
  makeCallout,
  makeCard,
  makeSection,
  makeColumns,
} from "./makeTextAndLayoutFixtures";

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

/** Dataset ID referenced by the saved chart query. */
export const DATASET_ID = "00000000-0000-4000-8000-000000000001";

/** Sample saved chart query for the conversion and reader tests. */
export const SQL = `SELECT "month", sum("cases") AS "cases" FROM "${DATASET_ID}" GROUP BY 1`;

/** Saved map ID used to compare map references before and after conversion. */
export const MAP = "00000000-0000-4000-8000-000000000002" as AvaMap.Id;

/** A bar chart referencing query columns by name. */
export const UI_BAR = {
  /** Visualization type stored in the public chart config. */
  vizType: "bar",
  /** Name of the query column used for categories. */
  xAxisKey: "month",
  /** Series referencing the query column by name. */
  series: [{ renderAs: "bar", key: "cases" }],
  /** Arrangement of bars in each category. */
  layout: "group",
  /** Whether the chart shows a legend. */
  withLegend: false,
} as const;

/** A bar chart referencing query columns by their persisted IDs. */
export const AVA_BAR = {
  ...UI_BAR,
  /** Saved ID of the query column used for categories. */
  xAxisKey: "month-id",
  /** Series referencing the query column by saved ID. */
  series: [{ renderAs: "bar", key: "cases-id" }],
} as const;

/** Bindings that connect the sample bar chart to its saved query. */
export const BINDINGS = {
  /** Version of the saved chart column binding format. */
  version: 1,
  /** Saved chart ID that owns these bindings. */
  scopeKey: "chart",
  /** Query whose output defines the saved column IDs. */
  sqlKey: SQL,
  /** Result columns and their saved IDs. */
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

function _makeUnversionedChart({
  id,
  prompt,
}: Readonly<{ id: string; prompt: string }>): ChartFixture {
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
}

function _makeVersionTwoLine({
  id,
  nlQuery,
}: Readonly<{
  id: string;
  nlQuery: { prompt: string; rawSql: string; generations: unknown[] };
}>): ChartFixture {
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
}

function _makeOldChart(
  options: Readonly<{ id: string; version: number | undefined }>,
): ChartFixture {
  const { id, version } = options;
  const prompt = "Cases by month";
  const nlQuery = { prompt, rawSql: SQL, generations: [] };
  switch (version) {
    case undefined:
      return _makeUnversionedChart({ id, prompt });
    case 1:
      return { type: "DataViz", props: { id, nlQuery } };
    case 2:
      return _makeVersionTwoLine({ id, nlQuery });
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

/** Builds a versioned page with top-level and nested charts. */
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
} satisfies {
  [Type in keyof PBlockPropsRegistry]: StoredBlock & { type: Type };
};
