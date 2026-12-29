import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { KernelDensitySpread } from "../KernelDensitySpread";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  fixtures,
} from "../KernelDensitySpread.fixtures";
import { inputSchema, type Input } from "../KernelDensitySpread.schema";

/** Draws the preset under every theme its tests use. */
export const kernelStage = makeCardStage<Input>({
  presetId: "kernel-density-spread",
  Preset: KernelDensitySpread,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** Every kind of field the rules of the preset are checked with. */
export const KERNEL_INPUTS = {
  default: DEFAULT_INPUT,
  changed: CHANGED_INPUT,
  /** The same change the other way round, with its circles. */
  narrower: { ...CHANGED_INPUT, showKernels: true },
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  /** A coarse grid, points on one place, and one that hardly counts. */
  coarse: {
    ...DEFAULT_INPUT,
    points: [
      { id: "a", x: 25, y: 25, weight: 1e-9 },
      { id: "b", x: 25, y: 25, weight: 2 },
      { id: "c", x: 100, y: 0, weight: 1.5 },
      { id: "d", x: 100, y: 0, weight: 0.5 },
    ],
    gridSize: 6,
  },
  /** Radii that differ too little for any cell to look different. */
  alike: {
    ...DEFAULT_INPUT,
    radii: { initial: 12.345, final: 12.4 },
    legendMaximum: 25,
  },
} satisfies Record<string, Input>;

/** The names of the inputs, as the keys they are. */
export const KERNEL_INPUT_NAMES = Object.keys(KERNEL_INPUTS) as Array<
  keyof typeof KERNEL_INPUTS
>;
