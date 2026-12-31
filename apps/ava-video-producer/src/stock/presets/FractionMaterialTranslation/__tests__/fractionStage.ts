import { prop } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { FractionMaterialTranslation } from "../FractionMaterialTranslation";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  minimumInput,
} from "../FractionMaterialTranslation.fixtures";
import { inputSchema, type Input } from "../FractionMaterialTranslation.schema";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme its tests use. */
export const fractionStage = makeCardStage<Input>({
  presetId: "fraction-material-translation",
  Preset: FractionMaterialTranslation,
  inputSchema,
  typeSteps: ["xs", "xl"],
});

/** Inputs by what each one shows. */
export const FRACTION_INPUTS = {
  /** One half in three materials that come to a shared table. */
  default: DEFAULT_INPUT,
  /** Every one of eight parts, at separate desks. */
  changed: changedInput,
  dense: denseInput,
  /** Two materials without any number. */
  minimum: minimumInput,
  /** A shared table without any number. */
  notationOff: { ...DEFAULT_INPUT, showFractionNotation: false },
  /** Three of eight parts, in another order of the materials. */
  threeOfEight: {
    ...DEFAULT_INPUT,
    fraction: { numerator: 3, denominator: 8 },
    representations: [
      {
        id: "chips",
        learnerLabel: "Alexandra, no. 7",
        materialLabel: "Eight round game chips",
        material: "counters",
      },
      {
        id: "strip",
        learnerLabel: "Bartholomew too.",
        materialLabel: "A strip of brown paper",
        material: "folded-paper",
      },
    ],
    lessonLabel: "Everybody shows the very same share.",
    caption: "Made up for a lesson about parts of a whole. No results.",
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const FRACTION_INPUT_NAMES = Object.keys(
  FRACTION_INPUTS,
) as ReadonlyArray<keyof typeof FRACTION_INPUTS>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawFraction({
  input = FRACTION_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return fractionStage.draw({ input, ...shot });
}

/** The texts of a frame. */
export function listTexts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(drawFraction(shot)).map(prop("label"));
}

/** Everything a frame paints under one mark, or under one value of it. */
export function getMarkedInk({
  markup,
  name,
  value,
}: Readonly<{ markup: string; name: string; value?: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/** The outer edge of each counter, from left to right. */
export function listCounters(shot: Readonly<Shot>): Ink[] {
  return getMarkedInk({
    markup: drawFraction(shot),
    name: "data-piece-owner",
    value: "counters",
  }).filter((_ink, index) => {
    // The fill and the rim of a counter are read one after the other.
    return index % 2 === 1;
  });
}

/** The dense input holds characters that the studio fonts do not have. */
export function getPaintThemesForInput(name: string): string[] {
  return fractionStage.paintThemes.filter((themeName) => {
    return name !== "dense" || !themeName.includes("studio");
  });
}

/** An input with another fraction. */
export function getInputWithFraction({
  numerator,
  denominator,
  input = FRACTION_INPUTS.default,
}: Readonly<{ numerator: number; denominator: number; input?: Input }>): Input {
  return { ...input, fraction: { numerator, denominator } };
}
