import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import {
  getInkFromMarkup,
  getMarkedShapes,
  type FrameInk,
  type InkShape,
} from "../../RevisionRestore/__tests__/SvgInk";
import { getThemeSource } from "../../RevisionRestore/__tests__/themeStage";
import { UncertaintyUnfold } from "../UncertaintyUnfold";
import { DEFAULT_INPUT, fixtures } from "../UncertaintyUnfold.fixtures";
import { inputSchema, type Input } from "../UncertaintyUnfold.schema";

const PRESET_ID = "uncertainty-unfold";

function _getFixture(fixtureId: string): Input {
  return fixtures.find(propEq("id", fixtureId))!.input;
}

function _makeEstimate([lower, point, upper]: readonly [
  number,
  number,
  number,
]): Input["estimate"] {
  return { label: DEFAULT_INPUT.estimate.label, lower, point, upper };
}

/** Prints as 23 characters, and as 24 when negated. */
const LONG_NUMBER = 1.2345678901234568e-300;
/** Prints as 24 characters, and as the longest number, 25, when negated. */
const LONGEST_NUMBER = 0.0000012345678901234567;

/** Schema-checked inputs that cover every relation between the markers. */
export const INPUTS: Readonly<Record<string, Input>> = Object.fromEntries(
  Object.entries({
    default: DEFAULT_INPUT,
    minimum: _getFixture("minimum"),
    dense: _getFixture("dense"),
    changed: _getFixture("changed"),
    "extreme-span": _getFixture("extreme-span"),
    "reference 9": {
      ...DEFAULT_INPUT,
      reference: { value: 9, label: "Demo planning allowance" },
      interpretation: "The allowance is above the whole range.",
    },
    "no reference": { ...DEFAULT_INPUT, reference: null },
    "hidden values": { ...DEFAULT_INPUT, showValues: false },
    "lower equals point": {
      ...DEFAULT_INPUT,
      estimate: _makeEstimate([3, 3, 8]),
    },
    "bounds one label width apart": {
      ...DEFAULT_INPUT,
      estimate: _makeEstimate([4.95, 5, 5.12]),
      reference: { value: 5.05, label: "Demo planning allowance" },
    },
    "reference on the upper bound": {
      ...DEFAULT_INPUT,
      reference: { value: 8, label: "Demo planning allowance" },
    },
    "reference at the end": {
      ...DEFAULT_INPUT,
      reference: { value: 10, label: "Demo planning allowance" },
    },
    "tiny span": {
      ...DEFAULT_INPUT,
      estimate: _makeEstimate([5, 5.0000001, 5.0000002]),
    },
    "tiny span at the start": {
      ...DEFAULT_INPUT,
      estimate: _makeEstimate([0, LONG_NUMBER, 2 * LONG_NUMBER]),
      reference: { value: 3 * LONG_NUMBER, label: "@".repeat(32) },
    },
    "tiny span at a long start": {
      ...DEFAULT_INPUT,
      axis: { min: -LONGEST_NUMBER, max: 10, unit: "hours" },
      estimate: _makeEstimate([
        -LONGEST_NUMBER,
        -0.9 * LONGEST_NUMBER,
        -0.8 * LONGEST_NUMBER,
      ]),
    },
    "tiny merged span at the end": {
      ...DEFAULT_INPUT,
      estimate: _makeEstimate([9.999999999999998, 10, 10]),
      reference: { value: 10, label: "@".repeat(32) },
    },
    "longest numbers": {
      ...DEFAULT_INPUT,
      axis: { min: -LONG_NUMBER, max: 4 * LONG_NUMBER, unit: "units" },
      estimate: _makeEstimate([-LONG_NUMBER, LONG_NUMBER, 3 * LONG_NUMBER]),
      reference: { value: 2.1 * LONG_NUMBER, label: "Long" },
    },
    "longest ends": {
      ...DEFAULT_INPUT,
      axis: { min: -LONGEST_NUMBER, max: LONGEST_NUMBER, unit: "units" },
      estimate: _makeEstimate([-0.000001, 0, 0.0000011]),
      reference: { value: 0.0000005, label: "Demo planning allowance" },
    },
    "longest hidden ends": {
      ...DEFAULT_INPUT,
      axis: { min: -LONGEST_NUMBER, max: 1, unit: "units" },
      estimate: _makeEstimate([-LONGEST_NUMBER, 0.5, 1]),
      reference: null,
      showValues: false,
    },
    "longest words": {
      ...DEFAULT_INPUT,
      axis: { min: -LONG_NUMBER, max: 4 * LONG_NUMBER, unit: "@".repeat(16) },
      estimate: {
        label: "@".repeat(32),
        lower: LONG_NUMBER,
        point: 1.1 * LONG_NUMBER,
        upper: 1.2 * LONG_NUMBER,
      },
      interval: {
        kind: "confidence-interval",
        label: `${"@".repeat(20)} ${"@".repeat(22)} ${"@".repeat(20)}`,
      },
      reference: { value: 1.15 * LONG_NUMBER, label: "@".repeat(32) },
      interpretation: `${"@".repeat(26)} ${"@".repeat(28)} ${"@".repeat(24)}`,
      contextLabel: "@".repeat(64),
    },
  }).map(([name, input]) => {
    return [name, inputSchema.parse(input)];
  }),
);

type StageOptions = Readonly<{
  frame: number;
  inputName?: string;
  themeName?: string;
}>;

/** One frame's element for a named input and theme. */
export function makeUncertaintyElement({
  frame,
  inputName = "default",
  themeName = "classic",
}: StageOptions): ReactElement {
  return createElement(VideoThemeProvider, {
    source: getThemeSource({ themeName, presetId: PRESET_ID }),
    element: "none",
    children: createElement(UncertaintyUnfold, {
      frame,
      input: INPUTS[inputName],
      accent: "#aabbcc",
      id: "uncertainty-stage",
    }),
  });
}

/** One frame's SVG markup, drawn on its own. */
export function drawUncertainty(options: StageOptions): string {
  return renderToStaticMarkup(
    createElement("svg", {}, makeUncertaintyElement(options)),
  );
}

const INKS = new Map<string, FrameInk>();

/** One frame read back as painted shapes and texts, drawn once per process. */
export function getUncertaintyInk({
  frame,
  inputName = "default",
  themeName = "classic",
}: StageOptions): FrameInk {
  const options = { frame, inputName, themeName };
  const key = JSON.stringify(options);
  const ink = INKS.get(key) ?? getInkFromMarkup(drawUncertainty(options));
  INKS.set(key, ink);
  return ink;
}

/** Where a value belongs on the ruler of a named input. */
export function getAxisX({
  inputName = "default",
  value,
}: Readonly<{ inputName?: string; value: number }>): number {
  const { min, max } = INPUTS[inputName].axis;
  // Halves keep the widest finite ruler finite.
  return 100 + 760 * ((value / 2 - min / 2) / (max / 2 - min / 2));
}

/** The painted shape under one marker, which must be the only one. */
export function getMarkedShape({
  marker,
  ...options
}: Parameters<typeof getUncertaintyInk>[0] & { marker: string }): InkShape {
  const shapes = getMarkedShapes({ ink: getUncertaintyInk(options), marker });
  assert.equal(shapes.length, 1, `${marker} at f${options.frame}`);
  return shapes[0];
}

/** Fails unless two canvas positions are as good as equal. */
export function assertNear({
  actual,
  expected,
  tolerance = 1e-6,
  context,
}: Readonly<{
  actual: number;
  expected: number;
  tolerance?: number;
  context: string;
}>): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${context}: ${actual} instead of ${expected}`,
  );
}
