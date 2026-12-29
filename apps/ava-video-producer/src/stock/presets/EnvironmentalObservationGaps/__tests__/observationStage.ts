import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { EnvironmentalObservationGaps } from "../EnvironmentalObservationGaps";
import {
  changedInput,
  DEFAULT_INPUT,
  fixtures,
} from "../EnvironmentalObservationGaps.fixtures";
import {
  inputSchema,
  type Input,
} from "../EnvironmentalObservationGaps.schema";

/** Draws the preset under every theme its tests use. */
export const observationStage = makeCardStage<Input>({
  presetId: "environmental-observation-gaps",
  Preset: EnvironmentalObservationGaps,
  inputSchema,
  typeSteps: ["3xs", "xs"],
});

function _getFixture(id: string): Input {
  const { input } = fixtures.find(propEq("id", id))!;
  return input;
}

const DENSE = _getFixture("dense");
const LETTERS = "W";

/** Twelve small cells with long latin names, for themes without 界. */
const WIDE: Input = {
  ...DENSE,
  cells: DENSE.cells.map((cell) => {
    return { ...cell, label: LETTERS.repeat(16) };
  }),
  metric: {
    ...DENSE.metric,
    label: LETTERS.repeat(26),
    unit: LETTERS.repeat(12),
    periodLabel: LETTERS.repeat(38),
  },
  fieldChecks: DENSE.fieldChecks.map((check) => {
    return { ...check, label: LETTERS.repeat(22) };
  }),
  decision: {
    actorLabel: LETTERS.repeat(32),
    actionLabel: LETTERS.repeat(32),
  },
  copy: {
    map: LETTERS.repeat(34),
    observed: LETTERS.repeat(34),
    missing: LETTERS.repeat(34),
    fieldCheck: LETTERS.repeat(34),
    pointSupport: LETTERS.repeat(34),
    areaUnit: LETTERS.repeat(8),
    disclaimer: LETTERS.repeat(48),
  },
};

/** Inputs by what each one shows. */
export const OBSERVATION_INPUTS = {
  /** Four cells with readings, two without, and one visit to cell B. */
  default: DEFAULT_INPUT,
  /** Four cells without a reading, no visit, no globe and no totals. */
  minimum: _getFixture("minimum"),
  /** Three visits to one of twelve cells, with 界 in every name. */
  dense: DENSE,
  /** Three visits to cell B. */
  changed: changedInput,
  /** Cells that do not start in the first row and column. */
  offset: _getFixture("offset-rectangle"),
  /** One visit to each of three cells. */
  separated: _getFixture("separated-checks"),
  /** The dense input in letters that every theme has. */
  wide: WIDE,
  /** Three visits to a small cell that has a reading of its own. */
  measured: {
    ...WIDE,
    fieldChecks: WIDE.fieldChecks.map((check) => {
      return { ...check, cellId: WIDE.cells[3].id };
    }),
  },
  /** Visits in every row, written in another order than they are made in. */
  reversed: {
    ...DEFAULT_INPUT,
    fieldChecks: ["e", "b", "a"].map((cellId, index) => {
      const value = 24 + index;
      return { id: `visit-${index}`, label: `Visit ${index}`, cellId, value };
    }),
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const OBSERVATION_INPUT_NAMES = Object.keys(
  OBSERVATION_INPUTS,
) as ReadonlyArray<keyof typeof OBSERVATION_INPUTS>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawObservation({
  input = OBSERVATION_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return observationStage.draw({ input, ...shot });
}

/** Everything painted under one mark. */
export function getMarkedInk({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[name] !== undefined;
  });
}
