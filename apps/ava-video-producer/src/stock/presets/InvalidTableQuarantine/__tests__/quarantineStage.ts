import assert from "node:assert/strict";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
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
import { InvalidTableQuarantine } from "../InvalidTableQuarantine";
import { DEFAULT_INPUT, FIXTURES } from "../InvalidTableQuarantine.fixtures";
import { inputSchema, type Input } from "../InvalidTableQuarantine.schema";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";

/** An axis-aligned box in canvas units. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** The parts of one drawn frame that say whether the table can be read. */
export type QuarantineFrame = {
  /** Undefined once nothing of the shutter is painted. */
  shutter: Box | undefined;
  /** The part of the table its contents are painted in, if any is. */
  contents: Box | undefined;
  /** Exact values of the table's own rows. */
  rows: string[];
  /** Every value painted as text, except in the attempted row. */
  values: string[];
  /** Widths of the bars that stand for values that cannot be read. */
  withheldWidths: number[];
  /** How many replacement rows are on their way in. */
  numIncoming: number;
  isReadable: boolean;
  /** Whether the read route is one unbroken line. */
  isRouteOpen: boolean;
  isReloadLabelShown: boolean;
  isReloadConfirmed: boolean;
  /** The outline of the attempt's own mark, when there is one. */
  attemptPath: string | undefined;
  /** How strongly the attempt's mark is drawn, from 0 to 1. */
  attemptOpacity: number;
  /** How strongly the attempted row is drawn, from 0 to 1. */
  attemptedRowOpacity: number;
};

const NO_RELOAD = { performed: false, rows: [] };

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  dense: FIXTURES[2].input,
  /** Four new rows for three, with an empty one and a space. */
  changed: FIXTURES[3].input,
  "hidden-attempt": { ...FIXTURES[3].input, showAttempt: false },
  "failed-no-reload": { ...DEFAULT_INPUT, reload: NO_RELOAD },
  "completed-no-reload": {
    ...DEFAULT_INPUT,
    attempt: { ...DEFAULT_INPUT.attempt, outcome: "completed" },
    reload: NO_RELOAD,
  },
  "hidden-no-reload": {
    ...DEFAULT_INPUT,
    reload: NO_RELOAD,
    showAttempt: false,
  },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

function _makeClassicRow({
  name,
  semantic,
}: Readonly<{
  name: string;
  semantic: Readonly<Record<string, unknown>>;
}>): StockThemeExtreme {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic } } }],
  };
}

const THEME_ROWS: StockThemeExtreme[] = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  _makeClassicRow({
    name: "spaced-heavy",
    semantic: {
      stroke: { scale: 3 },
      text: { graphic: { data: { letterSpacing: 2 } } },
    },
  }),
  _makeClassicRow({
    name: "slowest-everything",
    semantic: {
      motion: {
        tempo: 0.8,
        staggerScale: 3,
        loopFade: { graphic: 30 },
        travel: { easing: [0.25, 2, 0.75, -1] },
      },
    },
  }),
];

/** The theme each name draws with, extremes included. */
export const THEME_SOURCES: Readonly<Record<string, VideoThemeSource>> =
  Object.fromEntries(
    THEME_ROWS.map((extreme) => {
      return [
        extreme.name,
        makeVideoThemeSourceFromStockThemeExtreme({
          extreme,
          presetId: "invalid-table-quarantine",
        }),
      ];
    }),
  );

/** The motion a named theme gives the quarantine. */
export function getMotionFromThemeName(themeName: string): VideoMotion {
  const theme = makeResolvedVideoThemeFromSource(THEME_SOURCES[themeName]);
  return makeVideoMotionFromTokens(theme.semantic.motion);
}

type StageOptions = { frame: number; input: Input; themeName?: string };

/** One frame's element under a named theme, for a tree a test mounts. */
export function makeQuarantineElement({
  frame,
  input,
  themeName = "classic",
}: Readonly<StageOptions>): ReactElement {
  return createElement(VideoThemeProvider, {
    source: THEME_SOURCES[themeName],
    element: "none",
    children: createElement(InvalidTableQuarantine, {
      frame,
      input: inputSchema.parse(input),
      accent: "#51a7ff",
      id: "quarantine",
    }),
  });
}

/** Draws one frame on its own, under Classic unless a theme is named. */
export function drawQuarantine(options: Readonly<StageOptions>): string {
  return renderToStaticMarkup(
    createElement("svg", {}, makeQuarantineElement(options)),
  );
}

const ATTEMPT_START = "<g data-attempted-row=";

/** The attempted row with its line, or nothing while neither is drawn. */
export function getAttemptMarkup(markup: string): string {
  const start = markup.indexOf(ATTEMPT_START);
  return start < 0 ? "" : markup.slice(start, markup.lastIndexOf("</g></svg>"));
}

/** A frame without the attempted row, which is the last thing painted. */
export function getMarkupWithoutAttempt(markup: string): string {
  return markup.split(ATTEMPT_START)[0];
}

function _getBox(rect: string): Box {
  const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => {
    const value = rect.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
    assert.ok(value !== undefined, `${name} is missing on ${rect}`);
    return Number(value);
  });
  return { left: x, top: y, right: x + width, bottom: y + height };
}

/** A box, unless it is too low to paint anything. */
function _getPaintedBox(rect: string | undefined): Box | undefined {
  const box = rect ? _getBox(rect) : undefined;
  return box && box.bottom > box.top ? box : undefined;
}

function _getMatches({
  markup,
  pattern,
}: Readonly<{ markup: string; pattern: RegExp }>): string[] {
  return [...markup.matchAll(pattern)].map(([, value]) => {
    return value;
  });
}

/** The rect that cuts the table's contents, which are never drawn without. */
function _getContentsClip(markup: string): string {
  const clip = markup.match(
    /<clipPath id="([^"]*)">(?=<rect[^>]*>.*?clip-path="url\(#\1\)" data-table-contents)<rect[^>]*>/,
  );
  assert.ok(clip, "nothing cuts the table's contents");
  return clip[0];
}

/** Reads the gate, the rows and the marks out of one smooth-line frame. */
export function getQuarantineFrameFromMarkup(markup: string): QuarantineFrame {
  const route = markup.match(/data-read-path="true"><path[^>]*>/)?.[0] ?? "";
  return {
    shutter: _getPaintedBox(markup.match(/<rect data-read-shutter[^>]*>/)?.[0]),
    contents: _getPaintedBox(_getContentsClip(markup)),
    rows: _getMatches({
      markup,
      pattern: /data-table-row="\d+" data-raw-value="([^"]*)"/g,
    }),
    values: _getMatches({
      markup: getMarkupWithoutAttempt(markup),
      pattern: /data-literal-value="([^"]*)"/g,
    }),
    withheldWidths: _getMatches({
      markup,
      pattern: /<rect data-withheld-value[^>]* width="([^"]*)"/g,
    }).map(Number),
    numIncoming: markup.match(/data-reload-row="/g)?.length ?? 0,
    isReadable: markup.includes('data-readable="true"'),
    isRouteOpen: !route.includes("stroke-dasharray"),
    isReloadLabelShown: markup.includes("data-reload-label"),
    isReloadConfirmed: markup.includes('data-reload-outcome="complete"'),
    attemptPath: markup.match(
      /data-attempt-outcome="[^"]*"><path[^>]*? d="([^"]*)"/,
    )?.[1],
    attemptOpacity: Number(
      markup.match(
        /data-attempt-outcome="[^"]*"><path[^>]* opacity="([^"]*)"/,
      )?.[1] ?? 1,
    ),
    attemptedRowOpacity: Number(
      getAttemptMarkup(markup).match(/ opacity="([^"]*)"/)?.[1] ?? 1,
    ),
  };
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
