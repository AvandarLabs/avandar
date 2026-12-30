import { prop } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import {
  getPaintThemesFromStage,
  getTimingThemesFromStage,
} from "../../FeedbackRefinement/__tests__/getDistinctThemes";
import { makeTrackingThemes } from "../../FeedbackRefinement/__tests__/makeTrackingThemes";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { LinkedParameterRehearsal } from "../LinkedParameterRehearsal";
import { DEFAULT_INPUT, fixtures } from "../LinkedParameterRehearsal.fixtures";
import { inputSchema, type Input } from "../LinkedParameterRehearsal.schema";
import { LinkedParameterRehearsalTestState } from "./LinkedParameterRehearsal.test/LinkedParameterRehearsalTestState";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme the rehearsal tests use. */
export const rehearsalStage = makePresetStage<Input>({
  presetId: "linked-parameter-rehearsal",
  Preset: LinkedParameterRehearsal,
  inputSchema,
  themes: [
    ...makeTrackingThemes(),
    makeClassicTheme({
      name: "steeply-overshooting-travel",
      semantic: {
        motion: {
          easingProfile: "authored",
          travel: { easing: [0.3, 1.6, 0.6, 1.6] },
        },
      },
    }),
  ],
});

/** One theme for every way a theme can time the rehearsal. */
export const TIMING_THEMES = getTimingThemesFromStage(rehearsalStage);
/** One theme for every way a theme can paint a settled frame. */
const PAINT_THEMES = getPaintThemesFromStage(rehearsalStage);
const ARIAL_THEMES = PAINT_THEMES.filter((themeName) => {
  const { semantic } = rehearsalStage.getTheme(themeName);
  return semantic.text.graphic.data.fontId === "arial";
});

/** The paint themes whose fonts have every letter of an input. */
export function getPaintThemesForInput({
  source: { label },
}: Readonly<Input>): string[] {
  return /^[\x20-\x7e]*$/.test(label) ? PAINT_THEMES : ARIAL_THEMES;
}

const [, minimum, dense, changed, extremeSpan, cancellation] = fixtures.map(
  prop("input"),
);
const [adjacentTicks, longRules] =
  LinkedParameterRehearsalTestState.RULE_LAYOUT_INPUTS.map(prop("input"));

/** Shipped and derived rehearsals by what each one is for. */
export const REHEARSAL_INPUTS = {
  default: DEFAULT_INPUT,
  minimum,
  dense,
  changed,
  extremeSpan,
  cancellation,
  zeroTrial: {
    ...DEFAULT_INPUT,
    source: { ...DEFAULT_INPUT.source, trial: 0 },
  },
  fourOutputs: {
    ...DEFAULT_INPUT,
    outputs: [
      ...DEFAULT_INPUT.outputs,
      { ...DEFAULT_INPUT.outputs[0], id: "crates", label: "Demo crates" },
    ],
  },
  tinySteps: {
    ...DEFAULT_INPUT,
    source: { ...DEFAULT_INPUT.source, baseline: 0.001, trial: 0.004 },
  },
  adjacentTicks,
  longRules,
} satisfies Record<string, Input>;

/** A text of a frame: the box its letters stay within, and its words. */
export type Letters = Box & { label: string; baseline: number; x: number };

/** Every text of a frame, in paint order. */
export function getLettersFromMarkup(markup: string): Letters[] {
  return getDrawnStockPaintFromMarkup(markup).texts.map((text) => {
    const { left, top, right, bottom } = getLetterBoxFromDrawnText(text);
    const baseline = text.lines[0].baselineY ?? Number.NaN;
    return { left, top, right, bottom, label: text.label, baseline, x: text.x };
  });
}

/** One ruler of a frame: where it is, its raw value and what is shown. */
export type Lane = {
  id: string;
  y: number;
  pointerX: number;
  radius: number;
  value: number;
  shown: string;
  isRounded: boolean;
};

/** The value stands this far under its ruler, from this far on the right. */
const VALUE = { x: 716, dy: 20 };

/** The source and every output of a frame, from the top. */
export function getLanesFromMarkup(markup: string): Lane[] {
  const letters = getLettersFromMarkup(markup);
  const pointers = [
    ...markup.matchAll(
      /<circle[^>]*data-(?:source-pointer|output-id)="([^"]*)"[^>]*>/g,
    ),
  ];
  return pointers.map(([attributes, id]) => {
    const [y, pointerX, radius, value] = ["cy", "cx", "r", "data-value"].map(
      (name) => {
        return SvgAttributes.getNumberFromMarkup({ attributes, name });
      },
    );
    const line = letters.filter(({ baseline }) => {
      return Math.abs(baseline - y - VALUE.dy) < 0.5;
    });
    const shown = line
      .filter(({ x }) => {
        return Math.abs(x - VALUE.x) < 0.5;
      })
      .map(prop("label"));
    const isRounded = line.some(({ label }) => {
      return label === "≈";
    });
    return {
      id,
      y,
      pointerX,
      radius,
      value,
      shown: shown.join("|"),
      isRounded,
    };
  });
}
