import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { ParcelSetbackInset } from "../ParcelSetbackInset";
import {
  changedInput,
  defaultInput,
  fixtures,
} from "../ParcelSetbackInset.fixtures";
import { inputSchema, type Input } from "../ParcelSetbackInset.schema";

/** Draws the preset under every theme its tests use. */
export const setbackStage = makeCardStage<Input>({
  presetId: "parcel-setback-inset",
  Preset: ParcelSetbackInset,
  inputSchema,
  typeSteps: ["3xs", "md", "xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find((fixture) => {
    return fixture.id === id;
  })!.input;
}

/** The dense one in letters that fit in the widest spacing of any theme. */
const dense: Input = JSON.parse(
  JSON.stringify(_getFixture("dense")).replaceAll("M", "N"),
);
const [plot] = defaultInput.parcels;

/** Inputs by the story each one tells. */
export const SETBACK_INPUTS = {
  default: defaultInput,
  minimum: _getFixture("minimum"),
  dense,
  /** Nothing is left of the first plot, and no sizes. */
  changed: changedInput,
  /** The same plots with their sizes. */
  emptyWithSizes: { ...changedInput, showDimensions: true },
  /** The building is exactly as large as what is left. */
  exactFit: {
    ...defaultInput,
    setback: 5,
    structure: { ...defaultInput.structure, width: 25, height: 50 },
  },
  /** No distance at all. */
  noDistance: { ...defaultInput, setback: 0 },
  /** Sizes with as many digits as a number has, and nothing left of one. */
  longNumbers: {
    ...defaultInput,
    setback: 4.123456789012345,
    parcels: defaultInput.parcels.map((parcel, index) => {
      return {
        ...parcel,
        width: index === 0 ? 5.123456789012345 : 35.12345678901234,
        height: 60.12345678901234,
      };
    }),
  },
  /** Three plots wall to wall. */
  touching: {
    ...dense,
    parcels: dense.parcels.map((parcel, index) => {
      return { ...parcel, x: 10 + index * 25 };
    }),
  },
  /** Two small plots with nothing left, close to the edges and a large one. */
  crowded: {
    ...dense,
    setback: 15,
    parcels: [
      { ...plot, id: "0", label: "N".repeat(20), x: 0, y: 95, height: 5 },
      { ...plot, id: "1", x: 0, y: 0, width: 80, height: 80 },
      { ...plot, id: "2", x: 80, y: 40, width: 5, height: 5 },
    ],
    placement: { parcelId: "1", centerX: 40, centerY: 40 },
    structure: { ...dense.structure, width: 50, height: 50 },
  },
} satisfies Record<string, Input>;
