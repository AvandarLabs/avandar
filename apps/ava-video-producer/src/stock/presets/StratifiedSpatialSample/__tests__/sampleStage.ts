import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { StratifiedSpatialSample } from "../StratifiedSpatialSample";
import {
  changedInput,
  defaultInput,
  fixtures,
} from "../StratifiedSpatialSample.fixtures";
import { inputSchema, type Input } from "../StratifiedSpatialSample.schema";

/** Draws the preset under every theme its tests use. */
export const sampleStage = makeCardStage<Input>({
  presetId: "stratified-spatial-sample",
  Preset: StratifiedSpatialSample,
  inputSchema,
  typeSteps: ["3xs", "xl", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** The dense one in letters that fit in the widest spacing of any theme. */
const dense: Input = JSON.parse(
  JSON.stringify(_getFixture("dense")).replaceAll("M", "N"),
);

/** Inputs by the story each one tells. */
export const SAMPLE_INPUTS = {
  default: defaultInput,
  minimum: _getFixture("minimum"),
  dense,
  /** Only one part has a selected site. */
  changed: changedInput,
  /** Sites A and B lie on one point and only A is selected. */
  sharedPoint: {
    ...defaultInput,
    showUnselectedLabels: true,
    sites: defaultInput.sites.map((site) => {
      return site.id === "b" ? { ...site, x: 20, y: 20 } : site;
    }),
  },
  /** Twelve sites all over four narrow parts. */
  scattered: {
    ...dense,
    sites: dense.sites.map((site, index) => {
      const part = Math.floor(index / 3);
      return {
        ...site,
        x: part * 25 + 2 + (index % 3) * 10.5,
        y: 3 + index * 8,
      };
    }),
  },
} satisfies Record<string, Input>;
