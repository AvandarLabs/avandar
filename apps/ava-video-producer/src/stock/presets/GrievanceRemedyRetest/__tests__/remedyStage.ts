import { propEq } from "@avandar/utils";
import { GrievanceRemedyRetest } from "../GrievanceRemedyRetest";
import { DEFAULT_INPUT, fixtures } from "../GrievanceRemedyRetest.fixtures";
import { inputSchema, type Input } from "../GrievanceRemedyRetest.schema";
import { makeMarkedStage } from "./makeMarkedStage";

/** Draws the preset and finds its parts under every theme its tests use. */
export const remedyStage = makeMarkedStage<Input>({
  presetId: "grievance-remedy-retest",
  Preset: GrievanceRemedyRetest,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["xs", "md", "xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const LAMP = _getFixture("changed");

/** Inputs by the story each one tells. */
export const REMEDY_INPUTS = {
  default: DEFAULT_INPUT,
  dense: _getFixture("dense"),
  /** A lamp that stays dark, and a resident who says so. */
  changed: LAMP,
  /** The repair works, and the resident has not answered. */
  workingPending: {
    ...DEFAULT_INPUT,
    participantResponse: "pending",
  },
  /** Nobody has tried the repair. */
  notTested: {
    ...DEFAULT_INPUT,
    testResults: { before: "not-functioning", after: "not-tested" },
    participantResponse: "pending",
  },
  workingLamp: {
    ...LAMP,
    object: { kind: "desk-lamp", label: "Demo lamp" },
    testResults: { before: "not-functioning", after: "functioning" },
    participantResponse: "accepted",
    showComplaintMarker: true,
  },
  lockerWithoutMarker: { ...DEFAULT_INPUT, showComplaintMarker: false },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const REMEDY_NAMES = Object.keys(REMEDY_INPUTS) as Array<
  keyof typeof REMEDY_INPUTS
>;

/** The inputs in which the resident tries the object again. */
export const TESTED_NAMES = REMEDY_NAMES.filter((name) => {
  return REMEDY_INPUTS[name].testResults.after !== "not-tested";
});
