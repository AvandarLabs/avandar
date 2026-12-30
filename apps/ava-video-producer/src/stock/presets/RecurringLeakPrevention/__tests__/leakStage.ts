import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeMarkedStage,
  type Shot,
} from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { RecurringLeakPrevention } from "../RecurringLeakPrevention";
import { DEFAULT_INPUT, fixtures } from "../RecurringLeakPrevention.fixtures";
import { inputSchema, type Input } from "../RecurringLeakPrevention.schema";

/** Draws the preset and finds its parts under every theme its tests use. */
export const leakStage = makeMarkedStage<Input>({
  presetId: "recurring-leak-prevention",
  Preset: RecurringLeakPrevention,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["xs", "md", "xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** Inputs by the repair, what the test shows, and which words are on. */
export const LEAK_INPUTS = {
  /** A seal, and no more drops. */
  default: DEFAULT_INPUT,
  /** A wrench, no test and no captions. */
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  /** A wrench, drops that go on, and no captions. */
  changed: _getFixture("changed"),
  sealLeaking: { ...DEFAULT_INPUT, retest: "still-leaking" },
  untested: { ...DEFAULT_INPUT, retest: "not-tested" },
  stoppedWithoutCaptions: { ...DEFAULT_INPUT, showPhaseCaptions: false },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const LEAK_NAMES = Object.keys(LEAK_INPUTS) as Array<
  keyof typeof LEAK_INPUTS
>;

/** The words of the one result that an input names. */
export function getResult({ retest, labels }: Input): string {
  return {
    stopped: labels.stopped,
    "still-leaking": labels.continued,
    "not-tested": labels.untested,
  }[retest];
}

/** How solid a text is on a frame, or 0 when it is not painted. */
export function getTextOpacity({
  text,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ text: string }>>): number {
  const drawn = getDrawnStockPaintFromMarkup(
    leakStage.drawShot(shot),
  ).texts.filter(({ label }) => {
    return label === text;
  });
  return Math.max(
    0,
    ...drawn.map(({ lines }) => {
      return lines[0].opacity ?? 1;
    }),
  );
}
