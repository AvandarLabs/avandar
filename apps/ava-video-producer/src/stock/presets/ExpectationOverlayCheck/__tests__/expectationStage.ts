import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getMarkedInk } from "../../ComponentMaterialReturn/__tests__/materialStage";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { ExpectationOverlayCheck } from "../ExpectationOverlayCheck";
import { DEFAULT_INPUT, fixtures } from "../ExpectationOverlayCheck.fixtures";
import { inputSchema, type Input } from "../ExpectationOverlayCheck.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme its tests use. */
export const expectationStage = makeCardStage<Input>({
  presetId: "expectation-overlay-check",
  Preset: ExpectationOverlayCheck,
  inputSchema,
  typeSteps: ["3xs", "md"],
});

const [known, expired] = DEFAULT_INPUT.tests;
const UNTESTED = {
  id: "untested",
  label: "New ticket",
  inputLabel: "Ticket C",
  expected: "Ask",
  observed: null,
};

/** One case of each result: it matches, it differs, and nobody looked. */
const THREE: Input = {
  ...DEFAULT_INPUT,
  tests: [known, expired, UNTESTED],
};

/** Inputs by what each one shows. */
export const EXPECTATION_INPUTS = {
  default: DEFAULT_INPUT,
  /** Another case of a letter, a hinge, no inputs and no marks. */
  changed: fixtures[3].input,
  three: THREE,
  threeHinged: { ...THREE, sheetMotion: "hinge" },
  /** The same word with a space at its end. */
  spaces: {
    ...DEFAULT_INPUT,
    tests: [{ ...known, observed: "Admit " }, expired],
  },
  /** Nobody looked at the first case, and the outline hinges. */
  hingeUnobserved: {
    ...DEFAULT_INPUT,
    tests: [{ ...known, observed: null }, expired],
    sheetMotion: "hinge",
  },
  /** Both cases match, and no marks are shown. */
  matchWithoutMarks: {
    ...DEFAULT_INPUT,
    tests: [known, { ...expired, observed: "Hold" }],
    showStateGlyphs: false,
  },
  /** Three cases with the longest names there are. */
  dense: fixtures[2].input,
  denseHinged: { ...fixtures[2].input, sheetMotion: "hinge" },
} satisfies Record<string, Input>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/**
 * Draws one frame. The readers of painted boxes know moves and scales, so a
 * matrix without a slant is written as those.
 */
export function drawExpectation({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<Shot>): string {
  return expectationStage
    .draw({ input, ...shot })
    .replaceAll(
      /matrix\((\S+) 0 0 (\S+) (\S+) (\S+)\)/g,
      "translate($3 $4) scale($1 $2)",
    );
}

/** What a case has to say, worked out from its two values alone. */
export function getExpectedWord({
  input,
  index,
}: Readonly<{ input: Input; index: number }>): string {
  const { expected, observed } = input.tests[index];
  if (observed === null) {
    return input.labels.untested;
  }
  return Object.is(expected, observed)
    ? input.labels.match
    : input.labels.mismatch;
}

/** Every text of a frame, with how strongly it is painted. */
export function listTexts(
  shot: Readonly<Shot>,
): Array<{ label: string; opacity: number }> {
  return getDrawnStockPaintFromMarkup(drawExpectation(shot)).texts.map(
    ({ label, lines }) => {
      return { label, opacity: lines[0].opacity ?? 1 };
    },
  );
}

/** The moving outline and the observed frame of a case, as painted. */
export function getOutlines({
  index,
  ...shot
}: Readonly<Shot & Readonly<{ index: number }>>): {
  expected: Box | undefined;
  observed: Box | undefined;
} {
  const { id } = (shot.input ?? DEFAULT_INPUT).tests[index];
  const ink = getPaintedInkFromMarkup(drawExpectation(shot));
  const [expected, observed] = [
    "data-expected-sheet",
    "data-observed-frame",
  ].map((name) => {
    return getUnion(getMarkedInk({ ink, name, value: id }));
  });
  return { expected, observed };
}
