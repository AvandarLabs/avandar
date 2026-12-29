import { propEq } from "@avandar/utils";
import { makeMarkedStage } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { SchoolTransitionRehearsal } from "../SchoolTransitionRehearsal";
import { defaultInput, fixtures } from "../SchoolTransitionRehearsal.fixtures";
import { inputSchema, type Input } from "../SchoolTransitionRehearsal.schema";

/** Draws the preset and finds its parts under every theme its tests use. */
export const rehearsalStage = makeMarkedStage<Input>({
  presetId: "school-transition-rehearsal",
  Preset: SchoolTransitionRehearsal,
  inputSchema,
  defaultInput,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const ALONGSIDE = _getFixture("changed");

/** Inputs by the support and the traces each one shows. */
export const REHEARSAL_INPUTS = {
  /** The companion stands back, with the steps and without footprints. */
  default: defaultInput,
  dense: _getFixture("dense"),
  denseAlongside: {
    ..._getFixture("dense"),
    finalStepSupport: "alongside",
    showFootprints: true,
  },
  /** The companion comes along, with the steps and footprints. */
  changed: ALONGSIDE,
  stripOff: { ...ALONGSIDE, showPracticeStrip: false },
  stripOffStandsBack: { ...defaultInput, showPracticeStrip: false },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const REHEARSAL_NAMES = Object.keys(REHEARSAL_INPUTS) as Array<
  keyof typeof REHEARSAL_INPUTS
>;
