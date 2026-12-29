import { prop } from "@avandar/utils";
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
import { ResidentBudgetBallots } from "../ResidentBudgetBallots";
import { DEFAULT_INPUT, fixtures } from "../ResidentBudgetBallots.fixtures";
import { inputSchema, type Input } from "../ResidentBudgetBallots.schema";
import {
  getBallotPaintFromMarkup,
  getInkFromShapes,
  type BallotPaint,
  type Box,
  type PaintedText,
} from "./ballotPaint";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";

const [, MINIMUM, DENSE, CHANGED] = fixtures.map(prop("input"));

/** Eight papers with an ID that takes every line it is allowed. */
function _makeLongBallots(projectId: string | null): Input["ballots"] {
  return Array.from({ length: 8 }, (_, index) => {
    return { id: `${"界".repeat(14)}${index}`, projectId };
  });
}

/** Eight residents who all choose the same project, or none. */
export function makeConcentratedInput({
  projectId,
  tallyArrangement,
  showTotals = true,
}: Readonly<{
  projectId: string | null;
  tallyArrangement: Input["tallyArrangement"];
  showTotals?: boolean;
}>): Input {
  return {
    ...CHANGED,
    tallyArrangement,
    showTotals,
    ballots: _makeLongBallots(projectId),
  };
}

/** Eight residents spread over three projects and abstention. */
const MIXED: Input = {
  ...CHANGED,
  ballots: [
    "garden",
    null,
    "bench",
    "books",
    "garden",
    "bench",
    null,
    "bench",
  ].map((projectId, index) => {
    return { id: `r${index}`, projectId };
  }),
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  minimum: MINIMUM,
  dense: DENSE,
  "dense-rows": { ...DENSE, tallyArrangement: "rows" },
  changed: CHANGED,
  mixed: MIXED,
  "mixed-stacks": { ...MIXED, tallyArrangement: "stacks" },
  "first-stacks": makeConcentratedInput({
    projectId: "bench",
    tallyArrangement: "stacks",
  }),
  "first-rows": makeConcentratedInput({
    projectId: "bench",
    tallyArrangement: "rows",
    showTotals: false,
  }),
  "middle-stacks": makeConcentratedInput({
    projectId: "books",
    tallyArrangement: "stacks",
    showTotals: false,
  }),
  "last-stacks": makeConcentratedInput({
    projectId: "garden",
    tallyArrangement: "stacks",
  }),
  "last-rows": makeConcentratedInput({
    projectId: "garden",
    tallyArrangement: "rows",
  }),
  "abstained-stacks": makeConcentratedInput({
    projectId: null,
    tallyArrangement: "stacks",
  }),
  "two-projects": {
    ...makeConcentratedInput({ projectId: "books", tallyArrangement: "rows" }),
    projects: CHANGED.projects.slice(0, 2),
  },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every input above, by name. */
export const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

const THEME_ROWS: StockThemeExtreme[] = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({ fontSizeSteps: ["2xl"] }),
  {
    name: "medium-stagger-at-5",
    themeId: "classic",
    patches: [{ other: { video: { atomic: { stagger: { md: 5 } } } } }],
  },
  {
    name: "slow-together-reversing",
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: {
              motion: {
                tempo: 0.8,
                staggerScale: 0,
                travel: { easing: [0.25, 2, 0.75, -1] },
              },
            },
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
          presetId: "resident-budget-ballots",
        }),
      ];
    }),
  );

/** The motion a named theme gives the count. */
export function getMotionFromThemeName(themeName: string): VideoMotion {
  const theme = makeResolvedVideoThemeFromSource(THEME_SOURCES[themeName]);
  return makeVideoMotionFromTokens(theme.semantic.motion);
}

type StageOptions = { frame: number; input: Input; themeName?: string };

/** One frame's element under a named theme, for a tree a test mounts. */
export function makeBallotsElement({
  frame,
  input,
  themeName = "classic",
}: Readonly<StageOptions>): ReactElement {
  return createElement(VideoThemeProvider, {
    source: THEME_SOURCES[themeName],
    element: "none",
    children: createElement(ResidentBudgetBallots, {
      frame,
      input: inputSchema.parse(input),
      accent: "#51a7ff",
      id: "ballots",
    }),
  });
}

/** Draws one frame on its own, under Classic unless a theme is named. */
export function drawBallots(options: Readonly<StageOptions>): string {
  return renderToStaticMarkup(
    createElement("svg", {}, makeBallotsElement(options)),
  );
}

/** One paper as a frame paints it. */
export type DrawnPaper = {
  key: string;
  /** The whole sheet, clipped parts included. */
  sheet: Box;
  /** What is seen of it. Undefined when nothing is. */
  ink: Box | undefined;
  order: number;
};

/**
 * Where a paper's ID may be. The reader allows letters 1.3 times their size,
 * which on two lines is a fifth of a unit more than the lowest paper has.
 */
export function getWritingArea({ sheet }: Readonly<DrawnPaper>): Box {
  return { ...sheet, top: sheet.top - 0.11, bottom: sheet.bottom + 0.11 };
}

/** The parts of one drawn frame the ballot rules are about. */
export type BallotFrame = BallotPaint & {
  /** Papers in their residents' hands, on screen until they are cast. */
  residentPapers: DrawnPaper[];
  /** Papers brought out of the box or from behind the side screen. */
  tallyPapers: DrawnPaper[];
  /** Every text that is not written on a paper. */
  headings: PaintedText[];
  /** The IDs written on papers. */
  paperTexts: PaintedText[];
  /** Counts of the projects in authored order, then of the abstentions. */
  counts: number[];
  boxFront: Box | undefined;
};

function _getPapers({
  paint,
  marker,
}: Readonly<{ paint: BallotPaint; marker: string }>): DrawnPaper[] {
  const parts = paint.shapes.filter(({ markers }) => {
    return marker in markers;
  });
  const keys = [
    ...new Set(
      parts.map(({ markers }) => {
        return markers[marker];
      }),
    ),
  ];
  return keys.map((key) => {
    const shapes = parts.filter(({ markers }) => {
      return markers[marker] === key;
    });
    // The fill comes first, and stays exact when the outline is hand-drawn.
    const [{ shape, order }] = shapes;
    return { key, sheet: shape, ink: getInkFromShapes(shapes), order };
  });
}

/** The frames of the picture drawn last, by frame number. */
const drawnFrames: {
  picture: string | undefined;
  frames: Map<number, BallotFrame>;
} = { picture: undefined, frames: new Map() };

/**
 * Reads one drawn frame. Tests that look at the same input one after another
 * share its frames, and only the last input's frames are kept.
 */
export function getBallotFrame(options: Readonly<StageOptions>): BallotFrame {
  const { frame, input, themeName = "classic" } = options;
  const picture = `${themeName} ${JSON.stringify(input)}`;
  if (drawnFrames.picture !== picture) {
    drawnFrames.picture = picture;
    drawnFrames.frames.clear();
  }
  const known = drawnFrames.frames.get(frame);
  if (known) {
    return known;
  }
  const drawn = _readBallotFrame(options);
  drawnFrames.frames.set(frame, drawn);
  return drawn;
}

function _readBallotFrame(options: Readonly<StageOptions>): BallotFrame {
  const markup = drawBallots(options);
  const paint = getBallotPaintFromMarkup(markup);
  const isOnPaper = ({ markers }: PaintedText) => {
    return "data-ballot" in markers;
  };
  return {
    ...paint,
    residentPapers: _getPapers({ paint, marker: "data-resident-paper" }),
    tallyPapers: _getPapers({ paint, marker: "data-paper" }),
    headings: paint.texts.filter((text) => {
      return !isOnPaper(text);
    }),
    paperTexts: paint.texts.filter(isOnPaper),
    counts: [...markup.matchAll(/data-(?:total|abstentions)="(\d+)"/g)].map(
      ([, count]) => {
        return Number(count);
      },
    ),
    boxFront: getInkFromShapes(
      paint.shapes
        .filter(({ markers }) => {
          return "data-ballot-box" in markers;
        })
        .slice(0, 1),
    ),
  };
}

/** When papers are on the move: into the box, and later into their lanes. */
const MOVES = [
  { from: 36, to: 76 },
  { from: 108, to: 146 },
] as const;

/** Whole frames of a range, and quarter frames while papers move. */
export function getSampledFrames(
  range: Readonly<{ from: number; to: number }>,
): number[] {
  return getQuarterFrames(range).filter((frame) => {
    return (
      Number.isInteger(frame) ||
      MOVES.some(({ from, to }) => {
        return frame > from && frame < to;
      })
    );
  });
}

/** Quarter frames from one frame to another, both included. */
export function getQuarterFrames({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  return Array.from({ length: Math.round((to - from) * 4) + 1 }, (_, index) => {
    return from + index / 4;
  });
}
