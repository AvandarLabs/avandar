import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { GeometryDetailBudget } from "../GeometryDetailBudget";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  fixtures,
} from "../GeometryDetailBudget.fixtures";
import { inputSchema, type Input } from "../GeometryDetailBudget.schema";

/** Draws the preset under every theme its tests use. */
export const detailStage = makeCardStage<Input>({
  presetId: "geometry-detail-budget",
  Preset: GeometryDetailBudget,
  inputSchema,
  typeSteps: ["3xs", "xs", "md"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** Every kind of line the rules of the preset are checked with. */
export const DETAIL_INPUTS = {
  default: DEFAULT_INPUT,
  changed: CHANGED_INPUT,
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  /** The middle point lies exactly as far away as the tolerance allows. */
  exact: {
    ...DEFAULT_INPUT,
    vertices: [
      [10, 10],
      [50, 16],
      [90, 10],
    ],
  },
  /** Two points are equally far from the first chord. */
  tied: {
    ...DEFAULT_INPUT,
    vertices: [
      [10, 10],
      [30, 20],
      [60, 20],
      [90, 10],
    ],
    tolerance: 1,
  },
  /** One place is visited twice, and only one of the visits stays. */
  revisited: {
    ...DEFAULT_INPUT,
    vertices: [
      [10, 20],
      [50, 60],
      [54, 62],
      [50, 60],
      [90, 20],
    ],
  },
  /** Eight points within a few units of each other. */
  crowded: {
    ...DEFAULT_INPUT,
    vertices: [
      [50, 50],
      [51, 52],
      [52, 50],
      [53, 52],
      [54, 50],
      [55, 52],
      [56, 50],
      [57, 52],
    ],
    tolerance: 0.5,
  },
} satisfies Record<string, Input>;

/** The names of the inputs, as the keys they are. */
export const DETAIL_INPUT_NAMES = Object.keys(DETAIL_INPUTS) as Array<
  keyof typeof DETAIL_INPUTS
>;
