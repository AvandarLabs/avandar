import { propEq } from "@avandar/utils";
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
import { ReportPageBind } from "../ReportPageBind";
import { DEFAULT_INPUT, fixtures } from "../ReportPageBind.fixtures";
import { inputSchema, type Input } from "../ReportPageBind.schema";
import { getReportScheduleFromMotion } from "../reportScene/getReportScheduleFromMotion";
import { getReportFrameFromMarkup, type ReportFrame } from "./ReportPaint";
import type {
  ResolvedTypeStyle,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";

/** Wraps semantic video tokens as a patch of one built-in theme. */
function _makeExtreme({
  name,
  themeId = "classic",
  semantic,
}: Readonly<{
  name: string;
  themeId?: string;
  semantic: Readonly<Record<string, unknown>>;
}>): StockThemeExtreme {
  return { name, themeId, patches: [{ other: { video: { semantic } } }] };
}

const REVERSING = [0.25, 2, 0.75, -1];
const OVERSHOOTING = [0.34, 1.56, 0.64, 1];

/** Extremes that the shared table leaves out, as few presets meet them. */
const REPORT_EXTREMES: readonly StockThemeExtreme[] = [
  _makeExtreme({
    name: "studio-line-height-3.5",
    themeId: "figtree-studio",
    semantic: { text: { graphic: { data: { lineHeight: 3.5 } } } },
  }),
  {
    name: "studio-numbers-at-96",
    themeId: "figtree-studio",
    patches: [{ fontSizes: { "3xs": "96px" } }],
  },
  _makeExtreme({
    name: "reversing-reveal",
    semantic: { motion: { reveal: { easing: REVERSING } } },
  }),
  _makeExtreme({
    name: "overshooting-reveal",
    semantic: { motion: { reveal: { easing: OVERSHOOTING } } },
  }),
  _makeExtreme({
    name: "slowest-everything",
    semantic: {
      motion: {
        tempo: 0.8,
        staggerScale: 3,
        travel: { easing: OVERSHOOTING },
        loopFade: { graphic: 30 },
      },
    },
  }),
];

/** Every theme the report must hold under, by name. */
const THEMES: ReadonlyMap<string, StockThemeExtreme> = new Map(
  [
    ...["classic", "avandar", "figtree-studio", "inter-studio"].map(
      (themeId) => {
        return { name: themeId, themeId, patches: [] };
      },
    ),
    ...STOCK_THEME_EXTREMES.filter(({ name }) => {
      // The report reads neither of these two steps.
      return !/-(entrance|depart)$/u.test(name);
    }),
    ...makeStockTextExtremes({ fontSizeSteps: ["3xs"] }),
    ...REPORT_EXTREMES,
  ].map((extreme) => {
    return [extreme.name, extreme];
  }),
);

/** Every theme name, in table order. */
export const THEME_NAMES: readonly string[] = [...THEMES.keys()];

const SOURCES = new Map<string, VideoThemeSource>();

function _getSource(themeName: string): VideoThemeSource {
  const extreme = THEMES.get(themeName);
  if (!extreme) {
    throw new Error(`Unknown theme ${themeName}`);
  }
  const source =
    SOURCES.get(themeName) ??
    makeVideoThemeSourceFromStockThemeExtreme({
      extreme,
      presetId: "report-page-bind",
    });
  SOURCES.set(themeName, source);
  return source;
}

function _getFixture(fixtureId: string): Input {
  const fixture = fixtures.find(propEq("id", fixtureId));
  return fixture?.input ?? DEFAULT_INPUT;
}

function _makeDenseInput(text: string): Input {
  const dense = _getFixture("dense");
  return {
    ...dense,
    sections: dense.sections.map((section) => {
      return { ...section, body: text };
    }),
  };
}

/** Bodies of CJK text, which the studio fonts do not hold. */
export const WIDE_BODIES = "bodies that wrap to four lines";

/** A title whose middle word leaves no room beside it, on three lines. */
const LONGEST_TITLE = "a title that breaks into three lines";

const SENTENCE =
  "Sample counts cover paper, labels, folders and two pallets held for the reading room team.";

/** Schema-checked inputs that cover both views and every section count. */
export const INPUTS: Readonly<Record<string, Input>> = Object.fromEntries(
  Object.entries({
    default: DEFAULT_INPUT,
    "two-page spread": { ...DEFAULT_INPUT, finalView: "spread" },
    changed: _getFixture("changed"),
    "changed as a stack": { ..._getFixture("changed"), finalView: "stack" },
    minimum: _getFixture("minimum"),
    dense: _getFixture("dense"),
    "dense spread": { ..._getFixture("dense"), finalView: "spread" },
    "dense without numbers": {
      ..._getFixture("dense"),
      showPageNumbers: false,
    },
    [LONGEST_TITLE]: {
      ..._getFixture("dense"),
      finalView: "spread",
      reportTitle: `${"W".repeat(7)} ${"W".repeat(28)} ${"W".repeat(7)}`,
      sections: _makeDenseInput(SENTENCE).sections,
    },
    "every optional text left empty": {
      ..._getFixture("changed"),
      finalView: "stack",
      byline: "",
      sections: _makeDenseInput("").sections.map((section) => {
        return { ...section, heading: "" };
      }),
    },
    "three 90-character bodies": {
      ..._getFixture("changed"),
      finalView: "stack",
      sections: _makeDenseInput(SENTENCE).sections,
    },
    "three 90-character bodies in a spread": {
      ..._getFixture("changed"),
      sections: _makeDenseInput(SENTENCE).sections,
    },
    [WIDE_BODIES]: _makeDenseInput(
      `${"界".repeat(22)} ${"界".repeat(22)} ${"界".repeat(22)} ${"界".repeat(21)}`,
    ),
  }).map(([name, input]) => {
    return [name, inputSchema.parse(input)];
  }),
);

type StageOptions = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** One frame's element under a named theme, Classic by default. */
export function makeReportElement({
  frame,
  input = DEFAULT_INPUT,
  themeName = "classic",
}: Readonly<StageOptions>): ReactElement {
  return createElement(VideoThemeProvider, {
    source: _getSource(themeName),
    element: "none",
    children: createElement(ReportPageBind, {
      frame,
      input,
      accent: "#aabbcc",
      id: "report-stage",
    }),
  });
}

/** One frame's SVG markup, drawn on its own. */
export function drawReport(options: Readonly<StageOptions>): string {
  return renderToStaticMarkup(
    createElement("svg", {}, makeReportElement(options)),
  );
}

/** Frames already drawn, so checks of one frame share one drawing. */
const DRAWN = new Map<Input, Map<string, ReportFrame>>();

/** One frame read back as painted boxes and texts. */
export function getReportFrame({
  frame,
  input = DEFAULT_INPUT,
  themeName = "classic",
}: Readonly<StageOptions>): ReportFrame {
  const frames = DRAWN.get(input) ?? new Map<string, ReportFrame>();
  DRAWN.set(input, frames);
  const key = `${themeName}:${frame}`;
  const report =
    frames.get(key) ??
    getReportFrameFromMarkup(drawReport({ frame, input, themeName }));
  frames.set(key, report);
  return report;
}

/** One theme's motion and the text role the report is set in. */
export function getThemeParts(themeName: string): {
  motion: VideoMotion;
  role: ResolvedTypeStyle;
} {
  const { semantic } = makeResolvedVideoThemeFromSource(_getSource(themeName));
  return {
    motion: makeVideoMotionFromTokens(semantic.motion),
    role: semantic.text.graphic.data,
  };
}

/** Whether a theme's fonts hold every character of a named input. */
export function canDraw({
  themeName,
  inputName,
}: Readonly<{ themeName: string; inputName: string }>): boolean {
  return !(themeName.includes("studio") && inputName === WIDE_BODIES);
}

/** Whole frames, or steps of a fraction, from one frame through another. */
export function getFrames({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => {
    return from + i * step;
  });
}

/** The frame the report touches down on under one theme. */
export function getContactFrame({
  themeName,
  input = DEFAULT_INPUT,
}: Readonly<{ themeName: string; input?: Input }>): number {
  return getReportScheduleFromMotion({
    motion: getThemeParts(themeName).motion,
    numPages: input.sections.length,
  }).drop.to;
}
