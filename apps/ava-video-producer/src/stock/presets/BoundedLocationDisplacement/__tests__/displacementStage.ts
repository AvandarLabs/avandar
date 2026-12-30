import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { BoundedLocationDisplacement } from "../BoundedLocationDisplacement";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  fixtures,
} from "../BoundedLocationDisplacement.fixtures";
import { inputSchema, type Input } from "../BoundedLocationDisplacement.schema";

/** Draws the preset under every theme its tests use. */
export const displacementStage = makeCardStage<Input>({
  presetId: "bounded-location-displacement",
  Preset: BoundedLocationDisplacement,
  inputSchema,
  typeSteps: ["3xs", "xs", "md"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const [first, second] = DEFAULT_INPUT.locations;

/** Every kind of displacement the rules of the preset are checked with. */
export const DISPLACEMENT_INPUTS = {
  default: DEFAULT_INPUT,
  changed: CHANGED_INPUT,
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  /** One location alone, at the bound, with a name. */
  single: {
    ...DEFAULT_INPUT,
    locations: [{ ...first, offsetX: 6, offsetY: 8 }],
  },
  /** Three close together, two of them moved to one place, one unnamed. */
  crowded: {
    ...DEFAULT_INPUT,
    locations: [
      { ...first, x: 50, y: 50, offsetX: 3, offsetY: 0 },
      { ...second, x: 53, y: 53, offsetX: 0, offsetY: -3 },
      { id: "c", label: "", x: 56, y: 50, offsetX: -1, offsetY: 1 },
    ],
  },
} satisfies Record<string, Input>;

/** The names of the inputs, as the keys they are. */
export const DISPLACEMENT_INPUT_NAMES = Object.keys(
  DISPLACEMENT_INPUTS,
) as Array<keyof typeof DISPLACEMENT_INPUTS>;
