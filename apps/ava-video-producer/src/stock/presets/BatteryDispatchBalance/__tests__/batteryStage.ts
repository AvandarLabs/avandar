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
import { BatteryDispatchBalance } from "../BatteryDispatchBalance";
import { DEFAULT_INPUT, fixtures } from "../BatteryDispatchBalance.fixtures";
import { inputSchema, type Input } from "../BatteryDispatchBalance.schema";
import type { VideoThemeSource } from "../../../../videoTheme/videoTheme.types";
import { prop } from "@avandar/utils";

const [, MINIMUM, DENSE, CHANGED, VERTICAL_DENSE, ALL_LOST, FRACTIONAL] =
  fixtures.map(prop("input"));

/** Every label at its longest, in the widest letter a font has. */
function _makeWideInput({
  orientation,
  letter,
}: Readonly<{
  orientation: Input["orientation"];
  letter: string;
}>): Input {
  const label = letter.repeat(32);
  const caption = letter.repeat(26);
  return {
    ...CHANGED,
    orientation,
    windows: {
      chargeLabel: label,
      dispatchLabel: label,
      sourceLabel: label,
      loadLabel: label,
    },
    decision: { actorLabel: label, actionLabel: label },
    copy: {
      capacity: caption,
      stored: caption,
      input: caption,
      delivered: caption,
      chargeLoss: caption,
      dischargeLoss: caption,
      unit: letter.repeat(8),
      disclaimer: letter.repeat(48),
    },
  };
}

const RESIDUAL: Input = {
  ...DEFAULT_INPUT,
  cycle: { ...DEFAULT_INPUT.cycle, deliveredKwh: 6 },
};
/** Energy stored before the cycle leaves it, and none is charged. */
const PRIOR_ONLY: Input = {
  ...DEFAULT_INPUT,
  battery: { capacityKwh: 12, initialStoredKwh: 3 },
  cycle: {
    chargeInputKwh: 0,
    chargeLossKwh: 0,
    deliveredKwh: 2,
    dischargeLossKwh: 1,
  },
};
/** Energy leaves the battery and all of it is lost on the way. */
const ZERO_DELIVERY: Input = {
  ...DEFAULT_INPUT,
  cycle: { ...DEFAULT_INPUT.cycle, deliveredKwh: 0, dischargeLossKwh: 2 },
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  minimum: MINIMUM,
  dense: DENSE,
  changed: CHANGED,
  "changed-vertical": { ...CHANGED, orientation: "vertical" },
  "vertical-dense": VERTICAL_DENSE,
  "all-lost-hidden": ALL_LOST,
  "all-lost-shown": { ...ALL_LOST, showLossChannels: true },
  "fractional-drain": FRACTIONAL,
  residual: RESIDUAL,
  "prior-only": PRIOR_ONLY,
  "prior-only-vertical": { ...PRIOR_ONLY, orientation: "vertical" },
  "zero-delivery": ZERO_DELIVERY,
  "zero-delivery-vertical": { ...ZERO_DELIVERY, orientation: "vertical" },
  "wide-letters": _makeWideInput({ orientation: "horizontal", letter: "W" }),
  "wide-letters-vertical": _makeWideInput({
    orientation: "vertical",
    letter: "W",
  }),
  "wide-signs": _makeWideInput({ orientation: "horizontal", letter: "@" }),
  "wide-signs-vertical": _makeWideInput({
    orientation: "vertical",
    letter: "@",
  }),
  /** Too small for a number with a fixed count of decimals. */
  "tiny-store": {
    ...DEFAULT_INPUT,
    battery: { capacityKwh: 1e-101, initialStoredKwh: 1e-101 },
    cycle: {
      chargeInputKwh: 0,
      chargeLossKwh: 0,
      deliveredKwh: 0,
      dischargeLossKwh: 0,
    },
  },
  /** The stored energy vanishes in a binary sum with the large amounts. */
  "tiny-store-large-loss": {
    ...DEFAULT_INPUT,
    battery: { capacityKwh: 1e-14, initialStoredKwh: 1e-14 },
    cycle: {
      chargeInputKwh: 1000,
      chargeLossKwh: 1000,
      deliveredKwh: 0,
      dischargeLossKwh: 0,
    },
  },
  "long-amounts": {
    ...DEFAULT_INPUT,
    battery: { capacityKwh: 9999.123456789, initialStoredKwh: 1234.123456789 },
    cycle: {
      chargeInputKwh: 5678.987654321,
      chargeLossKwh: 123.456789123,
      deliveredKwh: 4321.123456789,
      dischargeLossKwh: 234.567891234,
    },
  },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every input above, by name. */
export const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

/** Classic with one patch of its motion tokens. */
function _makeMotionRow({
  name,
  motion,
}: Readonly<{
  name: string;
  motion: Record<string, unknown>;
}>): StockThemeExtreme {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic: { motion } } } }],
  };
}

const THEME_ROWS: StockThemeExtreme[] = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({
    fontSizeSteps: ["3xs", "xs", "2xl", "md"],
    textRoles: ["secondary"],
  }),
  _makeMotionRow({
    name: "slow-and-wide",
    motion: { tempo: 0.8, staggerScale: 3 },
  }),
  _makeMotionRow({
    name: "slowest-everything",
    motion: {
      tempo: 0.8,
      staggerScale: 3,
      loopFade: { graphic: 30 },
      travel: { easing: [0.25, 2, 0.75, -1] },
    },
  }),
  // Sizes between two fixed ones, which every text has room for.
  {
    name: "own-type-steps",
    themeId: "classic",
    patches: [
      { fontSizes: { "3xs": "15px", xs: "17px", "2xl": "26px", md: "17px" } },
    ],
  },
  // Slower and faster than the theme editor allows. A patch can still ask.
  _makeMotionRow({ name: "half-tempo", motion: { tempo: 0.5 } }),
  _makeMotionRow({
    name: "half-tempo-long-fade",
    motion: { tempo: 0.5, loopFade: { graphic: 30 } },
  }),
  _makeMotionRow({ name: "hundredfold-tempo", motion: { tempo: 100 } }),
];

/** The theme each name draws with, extremes included. */
export const THEME_SOURCES: Readonly<Record<string, VideoThemeSource>> =
  Object.fromEntries(
    THEME_ROWS.map((extreme) => {
      return [
        extreme.name,
        makeVideoThemeSourceFromStockThemeExtreme({
          extreme,
          presetId: "battery-dispatch-balance",
        }),
      ];
    }),
  );

/** Every theme above, by name. */
export const THEME_NAMES = Object.keys(THEME_SOURCES);

/** The motion a named theme gives the cycle. */
export function getMotionFromThemeName(themeName: string): VideoMotion {
  return makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(THEME_SOURCES[themeName]).semantic.motion,
  );
}

type StageOptions = {
  frame: number;
  inputName?: InputName;
  themeName?: string;
};

/** One frame's element under a named theme, for a tree a test mounts. */
export function makeBatteryElement({
  frame,
  inputName = "default",
  themeName = "classic",
}: Readonly<StageOptions>): ReactElement {
  return createElement(VideoThemeProvider, {
    source: THEME_SOURCES[themeName],
    element: "none",
    children: createElement(BatteryDispatchBalance, {
      frame,
      input: inputSchema.parse(INPUTS[inputName]),
      accent: "#51a7ff",
      id: "battery",
    }),
  });
}

/** Draws one frame on its own, under Classic unless a theme is named. */
export function drawBattery(options: Readonly<StageOptions>): string {
  return renderToStaticMarkup(
    createElement("svg", {}, makeBatteryElement(options)),
  );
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
