import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { LocationUncertaintyBoundary } from "../LocationUncertaintyBoundary";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../LocationUncertaintyBoundary.fixtures";
import { inputSchema, type Input } from "../LocationUncertaintyBoundary.schema";

/** Draws the preset under every theme its tests use. */
export const locationStage = makeCardStage<Input>({
  presetId: "location-uncertainty-boundary",
  Preset: LocationUncertaintyBoundary,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

function _makeFocusInput(focus: Partial<Input["locations"][number]>): Input {
  return {
    ...DEFAULT_INPUT,
    locations: DEFAULT_INPUT.locations.map((location) => {
      return location.id === "b" ? { ...location, ...focus } : location;
    }),
  };
}

/** Inputs by the story each one tells. The focused record is at x 48. */
export const LOCATION_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  changed: fixtures[3].input,
  unicode: fixtures[4].input,
  /** The circle ends one short of the border. */
  contained: _makeFocusInput({ radius: 1 }),
  /** The circle meets the border at x 50 in a single point. */
  touching: _makeFocusInput({ radius: 2 }),
  /** The circle lies in no district at all. */
  outside: {
    ..._makeFocusInput({ x: 50, y: 50, radius: 5 }),
    districts: [
      {
        id: "w",
        label: "Demo West",
        polygon: [
          [0, 0],
          [40, 0],
          [40, 100],
          [0, 100],
        ],
      },
      {
        id: "e",
        label: "Demo East",
        polygon: [
          [60, 0],
          [100, 0],
          [100, 100],
          [60, 100],
        ],
      },
    ],
  },
  /** The circle reaches into a notch and crosses three of its sides. */
  hollow: {
    ..._makeFocusInput({ x: 20, y: 30, radius: 12 }),
    districts: [
      {
        id: "w",
        label: "Demo West",
        polygon: [
          [0, 0],
          [40, 0],
          [40, 100],
          [25, 100],
          [25, 40],
          [15, 40],
          [15, 100],
          [0, 100],
        ],
      },
      {
        id: "e",
        label: "Demo East",
        polygon: [
          [60, 0],
          [100, 0],
          [100, 100],
          [60, 100],
        ],
      },
    ],
  },
} satisfies Record<string, Input>;
