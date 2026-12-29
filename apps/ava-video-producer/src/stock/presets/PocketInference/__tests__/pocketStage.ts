import test from "node:test";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
  type StageOptions,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { PocketInference } from "../PocketInference";
import { DEFAULT_INPUT, fixtures } from "../PocketInference.fixtures";
import { inputSchema, type Input } from "../PocketInference.schema";
import { prop } from "@avandar/utils";

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  "dense laptop": { ...fixtures[2].input, deviceShape: "laptop" },
  changed: fixtures[3].input,
  "phone without labels": { ...fixtures[2].input, showLabels: false },
  "tablet without labels": { ...DEFAULT_INPUT, showLabels: false },
  "laptop without labels": { ...fixtures[3].input, showLabels: false },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];

/**
 * The inputs a rule is checked on under a theme: all of them under the
 * built-in ones, and a tablet and both kinds of phone, which has the least
 * room, under the extremes.
 */
export function getNames(themeName: string): InputName[] {
  return BUILT_IN.includes(themeName)
    ? (Object.keys(INPUTS) as InputName[])
    : ["default", "dense", "phone without labels"];
}

const STAGE = makePresetStage<Input>({
  presetId: "pocket-inference",
  Preset: PocketInference,
  inputSchema,
  themes: [
    // Curves that hardly move at first, or hardly move after that.
    ...Object.entries({
      "slow-start": [0.9, 0, 1, 0.4],
      "fast-start": [0, 0.9, 0.1, 1],
    }).map(([name, easing]) => {
      const steps = ["travel", "entrance"].map((step) => {
        return [step, { easing }];
      });
      return makeClassicTheme({
        name,
        semantic: { motion: Object.fromEntries(steps) },
      });
    }),
    // Every duration endless, and a stagger of endless times nothing.
    makeClassicTheme({
      name: "tempo-0-together",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    makeClassicTheme({
      name: "clear-colors",
      semantic: { color: { elevated: "#ffffff40", surface: "#14202840" } },
    }),
    makeClassicTheme({
      name: "roundest-corners",
      semantic: { corner: { scale: 2 } },
    }),
  ],
});

/** The preset under each of its themes. */
export const { themeNames, makeElement, draw, getTheme } = STAGE;

/** The least opacity that can be told from nothing. */
export const VISIBLE_OPACITY = 0.1;

/** One drawn frame. Its paint is read once, when a test asks for it. */
export type PocketFrame = {
  markup: string;
  readonly ink: Ink[];
  /** The visible words. */
  readonly texts: DrawnText[];
};

/** Draws one frame and reads its paint. */
export function readFrame(options: Readonly<StageOptions<Input>>): PocketFrame {
  const markup = draw(options);
  if (/NaN|Infinity/.test(markup)) {
    throw new Error(`f${options.frame} draws something that is no number`);
  }
  const kept: { ink?: Ink[]; texts?: DrawnText[] } = {};
  return {
    markup,
    get ink() {
      kept.ink ??= getPaintedInkFromMarkup(markup);
      return kept.ink;
    },
    get texts() {
      kept.texts ??= getDrawnStockPaintFromMarkup(markup).texts;
      return kept.texts;
    },
  };
}

/** Everything painted inside elements with a data name. */
export function getInkWithData({
  ink,
  name,
}: Readonly<{ ink: readonly Ink[]; name: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return name in data;
  });
}

/** The strongest opacity among some paint, 0 without any. */
export function getOpacity(ink: ReadonlyArray<{ opacity: number }>): number {
  return Math.max(
    0,
    ...ink.map(prop("opacity")),
  );
}

/** Registers one test per theme. */
export function testUnderEveryTheme(
  claim: string,
  check: (themeName: string) => void,
): void {
  themeNames.forEach((themeName) => {
    test(`${claim} under ${themeName}`, () => {
      check(themeName);
    });
  });
}
