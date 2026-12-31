import { prop } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { SharedExperimentPredictions } from "../SharedExperimentPredictions";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  minimumInput,
} from "../SharedExperimentPredictions.fixtures";
import { inputSchema, type Input } from "../SharedExperimentPredictions.schema";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme its tests use. */
export const experimentStage = makeCardStage<Input>({
  presetId: "shared-experiment-predictions",
  Preset: SharedExperimentPredictions,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "2xl"],
});

/** Inputs by what each one shows. */
export const EXPERIMENT_INPUTS = {
  /** Three different predictions around the stop. */
  default: DEFAULT_INPUT,
  /** Everybody expects the ball to stay, and it does. */
  changed: changedInput,
  /** Four equal predictions at the end of the ruler, where the ball stops. */
  dense: denseInput,
  minimum: minimumInput,
  /** Fractions close to both ends, and a stop right beside one of them. */
  fractionsNearEnds: {
    ...DEFAULT_INPUT,
    learners: [
      { id: "a", label: "Learner A", predictionDistance: 0.4 },
      { id: "b", label: "Learner B", predictionDistance: 35.6 },
    ],
    observationDistance: 35.5,
    showDistanceDifferences: true,
  },
  /** Flags so close that the line of one leads through the next ones. */
  crowded: {
    ...DEFAULT_INPUT,
    learners: [
      { id: "a", label: "Alexandria Quill", predictionDistance: 19 },
      { id: "b", label: "Bartholomew Gray", predictionDistance: 18 },
      { id: "c", label: "Learner C", predictionDistance: 20.5 },
      { id: "d", label: "Learner D", predictionDistance: 18 },
    ],
    observationDistance: 19,
    showDistanceDifferences: true,
  },
  /** All switches on, with the ball far past the predictions. */
  farStop: {
    ...DEFAULT_INPUT,
    observationDistance: 36,
    showDistanceDifferences: true,
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const EXPERIMENT_INPUT_NAMES = Object.keys(
  EXPERIMENT_INPUTS,
) as ReadonlyArray<keyof typeof EXPERIMENT_INPUTS>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawExperiment({
  input = EXPERIMENT_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return experimentStage.draw({ input, ...shot });
}

/** The place on the ruler that the brief gives a distance. */
export function getRulerX({
  distance,
  input = EXPERIMENT_INPUTS.default,
}: Readonly<{ distance: number; input?: Input }>): number {
  return 450 + (430 * distance) / input.track.maximum;
}

/** The texts of a frame. */
export function listTexts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(drawExperiment(shot)).map(prop("label"));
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

/** The middle and the radius of the ball. */
export function getBall(markup: string): {
  x: number;
  y: number;
  radius: number;
} {
  const [{ left, right, top, bottom }] = getMarkedInk({
    markup,
    name: "data-ball-distance",
  });
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    radius: (right - left) / 2,
  };
}

/** Where the pole of each flag stands. */
export function listFlagXs(markup: string): number[] {
  return Array.from(
    markup.matchAll(
      /data-prediction-id="[^"]*" data-prediction-distance="[^"]*" transform="translate\(([-.\de]+) /g,
    ),
    ([, x]) => {
      return Number(x);
    },
  );
}

/** The dense input holds characters that the studio fonts do not have. */
export function getPaintThemesForInput(name: string): string[] {
  return experimentStage.paintThemes.filter((themeName) => {
    return name !== "dense" || !themeName.includes("studio");
  });
}
