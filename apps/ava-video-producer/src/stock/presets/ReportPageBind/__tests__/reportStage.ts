import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  makeVideoMotionFromTokens,
  type VideoMotion,
} from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { ReportPageBind } from "../ReportPageBind";
import { DEFAULT_INPUT, fixtures } from "../ReportPageBind.fixtures";
import { inputSchema, type Input } from "../ReportPageBind.schema";
import { getReportFrameFromMarkup, type ReportFrame } from "./ReportPaint";
import type {
  ResolvedTypeStyle,
  VideoThemePatch,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";

type ThemeRow = { themeId: string; patch?: VideoThemePatch };

/** Wraps semantic video tokens as a patch of Classic. */
function _makeClassicRow(
  semantic: Readonly<Record<string, unknown>>,
): ThemeRow {
  return { themeId: "classic", patch: { other: { video: { semantic } } } };
}

const WILDEST = { roughness: 3, bowing: 10, seed: 5, randomness: 10 };

/** Every theme the report must hold under, by name. */
const THEME_ROWS = {
  classic: { themeId: "classic" },
  avandar: { themeId: "avandar" },
  "figtree-studio": { themeId: "figtree-studio" },
  "inter-studio": { themeId: "inter-studio" },
  "heavy-lines": _makeClassicRow({ stroke: { scale: 3 } }),
  "rough-lines": _makeClassicRow({
    sketch: { shape: "$sketch.profile.rough", box: "$sketch.profile.rough" },
  }),
  "wildest-lines": _makeClassicRow({
    sketch: { shape: WILDEST, box: WILDEST },
    stroke: { scale: 3 },
  }),
  "numbers-36": { themeId: "classic", patch: { fontSizes: { "3xs": "36px" } } },
  "numbers-40": { themeId: "classic", patch: { fontSizes: { "3xs": "40px" } } },
  "numbers-96": { themeId: "classic", patch: { fontSizes: { "3xs": "96px" } } },
  "studio-numbers-96": {
    themeId: "figtree-studio",
    patch: { fontSizes: { "3xs": "96px" } },
  },
  "line-height-0.8": _makeClassicRow({
    text: { graphic: { data: { lineHeight: 0.8 } } },
  }),
  "line-height-2.4": _makeClassicRow({
    text: { graphic: { data: { lineHeight: 2.4 } } },
  }),
  "line-height-3.5": _makeClassicRow({
    text: { graphic: { data: { lineHeight: 3.5 } } },
  }),
  "studio-line-height-3.5": {
    themeId: "figtree-studio",
    patch: {
      other: {
        video: {
          semantic: { text: { graphic: { data: { lineHeight: 3.5 } } } },
        },
      },
    },
  },
  slow: _makeClassicRow({ motion: { tempo: 0.8 } }),
  fast: _makeClassicRow({ motion: { tempo: 1.5 } }),
  "stagger-0": _makeClassicRow({ motion: { staggerScale: 0 } }),
  "stagger-2": _makeClassicRow({ motion: { staggerScale: 2 } }),
  "stagger-3": _makeClassicRow({ motion: { staggerScale: 3 } }),
  "reversing-travel": _makeClassicRow({
    motion: {
      travel: { easing: [0.25, 2, 0.75, -1] },
      reveal: { easing: [0.25, 2, 0.75, -1] },
    },
  }),
  "overshooting-travel": _makeClassicRow({
    motion: {
      travel: { easing: [0.34, 1.56, 0.64, 1] },
      reveal: { easing: [0.34, 1.56, 0.64, 1] },
    },
  }),
  "long-loop-fade": _makeClassicRow({ motion: { loopFade: { graphic: 30 } } }),
  "slowest-everything": _makeClassicRow({
    motion: { tempo: 0.8, staggerScale: 3, loopFade: { graphic: 30 } },
  }),
} satisfies Record<string, ThemeRow>;

/** The name of one theme the report is drawn under. */
export type ThemeName = keyof typeof THEME_ROWS;

/** Every theme name, in table order. */
export const THEME_NAMES = Object.keys(THEME_ROWS) as ThemeName[];

const SOURCES = new Map<ThemeName, VideoThemeSource>();

function _getSource(themeName: ThemeName): VideoThemeSource {
  const known = SOURCES.get(themeName);
  if (known) {
    return known;
  }
  const { themeId, patch }: ThemeRow = THEME_ROWS[themeName];
  const source = VideoThemeSnapshots.toSource({
    snapshot: VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
      patches: patch ? [patch] : [],
    }),
    overrideIds: ["report-page-bind"],
  });
  SOURCES.set(themeName, source);
  return source;
}

function _getFixture(fixtureId: string): Input {
  const fixture = fixtures.find(({ id }) => {
    return id === fixtureId;
  });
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
  themeName?: ThemeName;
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
export function getThemeParts(themeName: ThemeName): {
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
}: Readonly<{ themeName: ThemeName; inputName: string }>): boolean {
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
