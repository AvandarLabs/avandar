import { propEq } from "@avandar/utils";
import { makeMarkedStage } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { PublicWorksMeasurementCheck } from "../PublicWorksMeasurementCheck";
import {
  defaultInput,
  fixtures,
} from "../PublicWorksMeasurementCheck.fixtures";
import { inputSchema, type Input } from "../PublicWorksMeasurementCheck.schema";

/** Draws the preset and finds its parts under every theme its tests use. */
export const measurementStage = makeMarkedStage<Input>({
  presetId: "public-works-measurement-check",
  Preset: PublicWorksMeasurementCheck,
  inputSchema,
  defaultInput,
  typeSteps: ["3xs", "xs", "md", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** The default input with two other lengths. */
function _getInputFromLengths({
  promised,
  observed,
  ...input
}: Readonly<{ promised: number; observed: number }> & Partial<Input>): Input {
  return {
    ...defaultInput,
    ...input,
    specification: { ...defaultInput.specification, length: promised },
    observation: { ...defaultInput.observation, length: observed },
  };
}

/** Inputs by the measurement each one shows. */
export const MEASUREMENT_INPUTS = {
  default: defaultInput,
  dense: _getFixture("dense"),
  /** A handrail that is longer than promised. */
  changed: _getFixture("changed"),
  equalLengths: _getInputFromLengths({ promised: 3, observed: 3 }),
  nearEqual: _getInputFromLengths({ promised: 4, observed: 4.05 }),
  shortest: _getInputFromLengths({ promised: 8, observed: 1 }),
  longest: _getInputFromLengths({
    promised: 1,
    observed: 8,
    structure: "handrail",
  }),
  withoutDifference: _getInputFromLengths({
    promised: 4,
    observed: 3,
    showDifference: false,
  }),
  equalWithoutDifference: _getInputFromLengths({
    promised: 3,
    observed: 3,
    showDifference: false,
  }),
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const MEASUREMENT_NAMES = Object.keys(MEASUREMENT_INPUTS) as Array<
  keyof typeof MEASUREMENT_INPUTS
>;

/** Where a length ends on the stage, worked out from the brief. */
export function getEndX(length: number): number {
  return 200 + 65 * length;
}

/** The frame on which the tape reaches the end of the structure. */
export function getArrival(themeName: string): number {
  const { scale } = measurementStage.getMotion(themeName);
  return 36 + Math.min(72, scale(72));
}
