import { prop, propEq } from "@avandar/utils";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { ContourSedimentRetention } from "../ContourSedimentRetention";
import { DEFAULT_INPUT, fixtures } from "../ContourSedimentRetention.fixtures";
import { inputSchema, type Input } from "../ContourSedimentRetention.schema";
import {
  getBoxFromPoints,
  getMarkedShapes,
  getSedimentFrameFromMarkup,
  type Box,
  type PaintedShape,
  type Point,
  type SedimentFrame,
} from "./SedimentPaint";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";

const ACCENT = "#aabbcc";

/** Classic with one patch of its semantic video tokens. */
function _makeClassicExtreme({
  name,
  semantic,
}: Readonly<{ name: string; semantic: object }>): StockThemeExtreme {
  const patches = [{ other: { video: { semantic } } }];
  return { name, themeId: "classic", patches };
}

/** Every line this preset draws, at the widest its token allows. */
const WIDEST_STROKES = {
  hairline: 12,
  outline: 12,
  default: 12,
  emphasis: 12,
  scale: 3,
};

/** The steps of the type scale this preset sets its copy in. */
const TYPE_STEPS = ["md", "xl", "6xl", "28"] as const;

/** Extremes that the shared table leaves out, as few presets meet them. */
const SEDIMENT_EXTREMES: readonly StockThemeExtreme[] = [
  _makeClassicExtreme({
    name: "widest-default-stroke",
    semantic: { stroke: { default: 12, scale: 3 } },
  }),
  _makeClassicExtreme({
    name: "widest-strokes",
    semantic: { stroke: WIDEST_STROKES },
  }),
  _makeClassicExtreme({
    name: "widest-rough-strokes",
    semantic: {
      stroke: WIDEST_STROKES,
      sketch: {
        shape: "$sketch.profile.rough",
        box: "$sketch.profile.rough",
      },
    },
  }),
  _makeClassicExtreme({
    name: "thinnest-strokes",
    semantic: { stroke: { ...WIDEST_STROKES, outline: 0, scale: 0.25 } },
  }),
  // A theme patched while it plays is not held to its tokens' ranges.
  ...[0.5, 0.1, 100].map((tempo) => {
    return _makeClassicExtreme({
      name: `live-tempo-${tempo}`,
      semantic: { motion: { tempo, loopFade: { graphic: 30 } } },
    });
  }),
  ...makeStockTextExtremes({ fontSizeSteps: TYPE_STEPS }),
  {
    name: "type-steps-nearby",
    themeId: "classic",
    patches: [
      { fontSizes: { md: "18px", xl: "16px", "6xl": "20px", 28: "24px" } },
    ],
  },
  {
    name: "tiny-type-steps",
    themeId: "classic",
    patches: [{ fontSizes: { md: "8px", xl: "8px", "6xl": "8px", 28: "8px" } }],
  },
  {
    name: "studio-line-height-3.5",
    themeId: "figtree-studio",
    patches: [
      {
        other: {
          video: {
            semantic: { text: { graphic: { data: { lineHeight: 3.5 } } } },
          },
        },
      },
    ],
  },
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
                travel: { easing: [0.34, 1.56, 0.64, 1] },
                loopFade: { graphic: 30 },
              },
            },
          },
        },
      },
    ],
  },
];

const THEMES: ReadonlyMap<string, StockThemeExtreme> = new Map(
  [
    ...["classic", "avandar", "figtree-studio", "inter-studio"].map(
      (themeId) => {
        return { name: themeId, themeId, patches: [] };
      },
    ),
    ...STOCK_THEME_EXTREMES,
    ...SEDIMENT_EXTREMES,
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
      presetId: "contour-sediment-retention",
    });
  SOURCES.set(themeName, source);
  return source;
}

/** The tokens the drawing sees under one theme. */
export function getTheme(themeName: string): ResolvedVideoTheme {
  return makeResolvedVideoThemeFromSource(_getSource(themeName));
}

function _makeSplit(sediment: Readonly<Input["sediment"]>): Input {
  return { ...DEFAULT_INPUT, sediment };
}

const DENSE = fixtures.find(propEq("id", "dense"))?.input ?? DEFAULT_INPUT;

/** Schema-checked inputs: every fixture, and splits the fixtures leave out. */
export const INPUTS: Readonly<Record<string, Input>> = Object.fromEntries(
  Object.entries({
    ...Object.fromEntries(
      fixtures.map(({ id, input }) => {
        return [id, input];
      }),
    ),
    "a very small retained share": _makeSplit({
      mobilizedKg: 8,
      retainedKg: 0.01,
    }),
    "a very small exported share": _makeSplit({
      mobilizedKg: 8,
      retainedKg: 7.99,
    }),
    "long raw decimals": {
      ..._makeSplit({
        mobilizedKg: 8.300000000000001,
        retainedKg: 0.1234567890123456,
      }),
      copy: { ...DEFAULT_INPUT.copy, unit: "@@@@@@@@" },
    },
    "smallest masses": _makeSplit({ mobilizedKg: 1e-12, retainedKg: 1e-13 }),
    "every optional text left empty": {
      ...DEFAULT_INPUT,
      copy: {
        mobilized: "",
        retained: "",
        exported: "",
        boundary: "",
        unit: "",
        disclaimer: "",
      },
    },
    "words that wrap badly": {
      ...DENSE,
      boundary: {
        slopeLabel: `${"W".repeat(20)} ${"W".repeat(20)}`,
        periodLabel: `W ${"W".repeat(38)} W`,
      },
      copy: {
        ...DENSE.copy,
        mobilized: `${"W".repeat(14)} ${"W".repeat(15)}`,
        retained: `W ${"W".repeat(26)} W`,
        boundary: `${"W".repeat(14)} ${"W".repeat(15)}`,
      },
    },
  }).map(([name, input]) => {
    return [name, inputSchema.parse(input)];
  }),
);

type StageOptions = { frame: number; input?: Input; themeName?: string };

/** One frame's element under a named theme, Classic by default. */
export function makeSedimentElement({
  frame,
  input = DEFAULT_INPUT,
  themeName = "classic",
}: Readonly<StageOptions>): ReactElement {
  return createElement(VideoThemeProvider, {
    source: _getSource(themeName),
    element: "none",
    children: createElement(ContourSedimentRetention, {
      frame,
      input,
      accent: ACCENT,
      id: "sediment-stage",
    }),
  });
}

/** One frame's SVG markup, drawn on its own. */
export function drawSediment(options: Readonly<StageOptions>): string {
  return renderToStaticMarkup(
    createElement("svg", {}, makeSedimentElement(options)),
  );
}

/** What a viewer can tell from one frame. */
export type SedimentFacts = {
  frame: number;
  drawn: SedimentFrame;
  /** Each stretch of sediment, as large as its mass makes it. */
  sediment: PaintedShape[];
  /** Everything drawn for the sediment, its outlines included. */
  sedimentInk: PaintedShape[];
  retained: Box | undefined;
  exported: Box | undefined;
  treatment: Box;
  hand: Point | undefined;
  head: Point | undefined;
  steward: PaintedShape[];
  hasArrow: boolean;
  labels: string[];
};

function _getMarkedBox({
  drawn,
  marker,
}: Readonly<{ drawn: SedimentFrame; marker: string }>): Box | undefined {
  const shapes = getMarkedShapes({ frame: drawn, marker }).filter((shape) => {
    return shape.right > shape.left;
  });
  return shapes.length === 0
    ? undefined
    : getBoxFromPoints(shapes.flatMap(prop("outlines")).flat());
}

function _getMarkedCenter(
  options: Readonly<{ drawn: SedimentFrame; marker: string }>,
): Point | undefined {
  const box = _getMarkedBox(options);
  return (
    box && { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }
  );
}

/** Reads one frame back as the facts a viewer can tell from it. */
export function getSedimentFacts({
  frame,
  input = DEFAULT_INPUT,
  themeName = "classic",
}: Readonly<StageOptions>): SedimentFacts {
  const drawn = getSedimentFrameFromMarkup(
    drawSediment({ frame, input, themeName }),
  );
  const { highlight } = getTheme(themeName).semantic.color;
  const treatment = _getMarkedBox({ drawn, marker: "data-treatment" });
  if (!treatment) {
    throw new Error(`No treatment at f${frame} under ${themeName}`);
  }
  return {
    frame,
    drawn,
    sediment: drawn.shapes.filter(({ fill, left, right }) => {
      return fill === highlight && right > left;
    }),
    sedimentInk: ["incoming", "retained", "exported"].flatMap((part) => {
      return getMarkedShapes({ frame: drawn, marker: `data-${part}-ribbon` });
    }),
    retained: _getMarkedBox({ drawn, marker: "data-retained-ribbon" }),
    exported: _getMarkedBox({ drawn, marker: "data-exported-ribbon" }),
    treatment,
    hand: _getMarkedCenter({ drawn, marker: "data-hand" }),
    head: _getMarkedCenter({ drawn, marker: "data-steward-head" }),
    steward: ["data-hand", "data-steward-head", "data-steward-body"].flatMap(
      (marker) => {
        return getMarkedShapes({ frame: drawn, marker });
      },
    ),
    hasArrow:
      getMarkedShapes({ frame: drawn, marker: "data-export-arrow" }).length > 0,
    labels: drawn.texts.map(prop("label")),
  };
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

/** The hill's cut edge: a straight slope down to flat ground at the exit. */
export function getHillY(x: number): number {
  return Math.min(380, 200 + ((x - 80) * 180) / 670);
}
