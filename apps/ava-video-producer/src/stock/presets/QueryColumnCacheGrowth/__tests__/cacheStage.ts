import assert from "node:assert/strict";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  makeVideoMotionFromTokens,
  type VideoMotion,
} from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import { QueryColumnCacheGrowth } from "../QueryColumnCacheGrowth";
import { DEFAULT_INPUT, FIXTURES } from "../QueryColumnCacheGrowth.fixtures";
import { inputSchema, type Input } from "../QueryColumnCacheGrowth.schema";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";

/** The parts of one drawn frame that the cache story is told with. */
export type CacheFrame = {
  tableWidth: number;
  /** IDs of the columns the table holds, from left to right. */
  columnIds: string[];
  /** Markup of each held column's heading and cells, by ID. */
  columns: Record<string, string>;
  /** Dashed slots for the columns still to be read, from left to right. */
  pending: Array<{ id: string; left: number; right: number }>;
  /** IDs of the headings the first request's routes lead to. */
  requestedIds: string[];
  /** IDs of the slots the second request's routes lead to. */
  missingRouteIds: string[];
  /** Which requests carry a check, by position. */
  checkedRequests: number[];
  notation: string | undefined;
};

const [KEY, NAME, VALUE] = DEFAULT_INPUT.columns;
const COUNT = { id: "count", label: "Visits", cells: ["7", "8", "8"] };
const TWO_NEW = {
  ...DEFAULT_INPUT,
  columns: [KEY, NAME, VALUE, COUNT],
  requests: [
    DEFAULT_INPUT.requests[0],
    { label: "Read items and visits", columnIds: ["value", "count"] },
  ],
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  /** What the film and the study that nest this preset pass it. */
  nested: {
    ...DEFAULT_INPUT,
    columns: [
      { id: "key", label: "Case", cells: ["HF-01", "HF-02", "HF-02"] },
      { id: "name", label: "District", cells: ["North", "South", "South"] },
      VALUE,
    ],
  },
  "two-new": TWO_NEW,
  "two-new-reversed": {
    ...TWO_NEW,
    requests: [
      DEFAULT_INPUT.requests[0],
      { label: "Read items and visits", columnIds: ["count", "key", "value"] },
    ],
  },
  "earlier-column": {
    ...DEFAULT_INPUT,
    cachedColumnIds: ["key", "value"],
    requests: [
      { label: "Read items", columnIds: ["value"] },
      { label: "Read names", columnIds: ["name"] },
    ],
  },
  blank: FIXTURES[3].input,
  dense: FIXTURES[2].input,
  minimum: FIXTURES[1].input,
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** The columns an input's second request adds, in the source's own order. */
export function getMissingIdsFromInput(input: Input): string[] {
  return input.columns
    .map(({ id }) => {
      return id;
    })
    .filter((id) => {
      return (
        input.requests[1].columnIds.includes(id) &&
        !input.cachedColumnIds.includes(id)
      );
    });
}

const THEME_ROWS: StockThemeExtreme[] = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  // The set notation takes its size from the theme.
  ...makeStockTextExtremes({ fontSizeSteps: ["xl"], textRoles: ["label"] }),
  {
    name: "slowest-everything",
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: {
              motion: {
                tempo: 0.8,
                staggerScale: 3,
                loopFade: { graphic: 30 },
                travel: { easing: [0.25, 2, 0.75, -1] },
              },
            },
          },
        },
      },
    ],
  },
];

/** The theme each name draws with, extremes included. */
export const THEME_SOURCES: Readonly<Record<string, VideoThemeSource>> =
  Object.fromEntries(
    THEME_ROWS.map((extreme) => {
      return [
        extreme.name,
        makeVideoThemeSourceFromStockThemeExtreme({
          extreme,
          presetId: "query-column-cache-growth",
        }),
      ];
    }),
  );

/** The motion a named theme gives the cache. */
export function getMotionFromThemeName(themeName: string): VideoMotion {
  const theme = makeResolvedVideoThemeFromSource(THEME_SOURCES[themeName]);
  return makeVideoMotionFromTokens(theme.semantic.motion);
}

type StageOptions = { frame: number; input: Input; themeName?: string };

/** One frame's element under a named theme, for a tree a test mounts. */
export function makeCacheElement({
  frame,
  input,
  themeName = "classic",
}: Readonly<StageOptions>): ReactElement {
  return createElement(VideoThemeProvider, {
    source: THEME_SOURCES[themeName],
    element: "none",
    children: createElement(QueryColumnCacheGrowth, {
      frame,
      input: inputSchema.parse(input),
      accent: "#51a7ff",
      id: "cache",
    }),
  });
}

/** Draws one frame on its own, under Classic unless a theme is named. */
export function drawCache(options: Readonly<StageOptions>): string {
  return renderToStaticMarkup(makeCacheElement(options));
}

/** The markup of a group from its marker to its own closing tag. */
export function getGroupFromMarkup({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): string {
  const start = markup.lastIndexOf("<g", markup.indexOf(marker));
  const tags = [...markup.slice(start).matchAll(/<(\/?)g\b[^>]*>/g)];
  const depths = tags.reduce<number[]>((all, [, closing]) => {
    return [...all, (all.at(-1) ?? 0) + (closing ? -1 : 1)];
  }, []);
  const last = tags[depths.indexOf(0)];
  return markup.slice(start, start + last.index + last[0].length);
}

function _getIds({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): string[] {
  return [...markup.matchAll(new RegExp(`${marker}="([^"]*)"`, "g"))].map(
    ([, id]) => {
      return id;
    },
  );
}

/** The number a pattern captures in a frame, which has to be there. */
export function getNumberFromMarkup({
  markup,
  pattern,
}: Readonly<{ markup: string; pattern: RegExp }>): number {
  const value = markup.match(pattern)?.[1];
  assert.ok(value !== undefined, `${pattern} is missing`);
  return Number(value);
}

/** Reads the table, slots, routes and checks out of one frame. */
export function getCacheFrameFromMarkup(markup: string): CacheFrame {
  const columnIds = _getIds({ markup, marker: "data-cache-column" });
  return {
    tableWidth: getNumberFromMarkup({
      markup,
      // A hand-drawn table is a group that starts with its exact paper.
      pattern: /data-cache-table="one"(?:[^>]*><g><rect)?[^>]* width="([^"]*)"/,
    }),
    columnIds,
    columns: Object.fromEntries(
      columnIds.map((id) => {
        const marker = `data-cache-column="${id}"`;
        return [id, getGroupFromMarkup({ markup, marker })];
      }),
    ),
    pending: _getIds({ markup, marker: "data-missing-column" }).map((id) => {
      const slot = getGroupFromMarkup({
        markup,
        marker: `data-missing-column="${id}"`,
      });
      const left = getNumberFromMarkup({
        markup: slot,
        pattern: /<rect[^>]* x="([^"]*)"/,
      });
      const width = getNumberFromMarkup({
        markup: slot,
        pattern: /<rect[^>]* width="([^"]*)"/,
      });
      return { id, left, right: left + width };
    }),
    requestedIds: _getIds({ markup, marker: "data-requested-column" }),
    missingRouteIds: _getIds({ markup, marker: "data-missing-route" }),
    checkedRequests: _getIds({ markup, marker: "data-covered-request" }).map(
      Number,
    ),
    notation: markup.match(/data-set-notation="true"[^>]*>([^<]*)</)?.[1],
  };
}

/** The room one stroke of a drawing's ink takes. */
export type InkBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** The four sides of a plain outline, half its stroke on either side. */
function _getSides(markup: string): InkBox[] {
  const get = (name: string): number => {
    return getNumberFromMarkup({
      markup,
      pattern: new RegExp(` ${name}="([^"]*)"`),
    });
  };
  const reach = get("stroke-width") / 2;
  const [x, y, width, height] = ["x", "y", "width", "height"].map(get);
  return [
    [x, y, x + width, y],
    [x + width, y, x + width, y + height],
    [x, y + height, x + width, y + height],
    [x, y, x, y + height],
  ].map(([left, top, right, bottom]) => {
    return {
      left: left - reach,
      top: top - reach,
      right: right + reach,
      bottom: bottom + reach,
    };
  });
}

/** The ink of the outline around the added columns, one box per stroke. */
export function getAddedOutlineInkFromMarkup(markup: string): InkBox[] {
  const marker = 'data-cache-added="true"';
  const plain = markup.match(new RegExp(`<rect ${marker}[^>]*>`))?.[0];
  if (plain) {
    return _getSides(plain);
  }
  return getHandDrawnInkFromMarkup(
    getGroupFromMarkup({ markup, marker }),
  ).flatMap(({ points, left }) => {
    const reach =
      Math.min(
        ...points.map(({ x }) => {
          return x;
        }),
      ) - left;
    // Every stroke is one curve: its start, two control points and its end.
    return Array.from({ length: points.length / 4 }, (_, index) => {
      const curve = points.slice(4 * index, 4 * index + 4);
      const xs = curve.map(({ x }) => {
        return x;
      });
      const ys = curve.map(({ y }) => {
        return y;
      });
      return {
        left: Math.min(...xs) - reach,
        top: Math.min(...ys) - reach,
        right: Math.max(...xs) + reach,
        bottom: Math.max(...ys) + reach,
      };
    });
  });
}

/** The circles where the drawn routes end. */
export function getPortsFromMarkup(
  markup: string,
): Array<{ top: number; bottom: number }> {
  return [
    ...markup.matchAll(
      /<circle cx="[^"]*" cy="([^"]*)" r="([^"]*)"[^>]* stroke-width="([^"]*)"/g,
    ),
  ].map(([, ...values]) => {
    const [cy, r, strokeWidth] = values.map(Number);
    const reach = r + strokeWidth / 2;
    return { top: cy - reach, bottom: cy + reach };
  });
}

/** Quarter frames from one frame to another, both included. */
export function getQuarterFrames({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  return Array.from({ length: (to - from) * 4 + 1 }, (_, index) => {
    return from + index / 4;
  });
}
