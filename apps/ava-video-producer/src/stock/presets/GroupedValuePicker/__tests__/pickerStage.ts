import { GroupedValuePicker } from "../GroupedValuePicker";
import { DEFAULT_INPUT, FIXTURES } from "../GroupedValuePicker.fixtures";
import { inputSchema } from "../GroupedValuePicker.schema";
import { makeCardStage } from "./makeCardStage";
import type { Input } from "../GroupedValuePicker.schema";

/** Draws the preset under every theme its tests use. */
export const pickerStage = makeCardStage<Input>({
  presetId: "grouped-value-picker",
  Preset: GroupedValuePicker,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl", "2xl"],
});

function _makeCount({
  values,
  ...patch
}: Readonly<Partial<Input> & { values: ReadonlyArray<number | null> }>): Input {
  return {
    ...DEFAULT_INPUT,
    ...patch,
    observations: values.map((value, index) => {
      return { id: "abcdef"[index], value };
    }),
  };
}

const included = { nullPolicy: "include-in-mode" } as const;

/** Inputs by the story each one tells. */
export const PICKER_INPUTS = {
  default: DEFAULT_INPUT,
  dense: FIXTURES[2].input,
  missingWins: _makeCount({ values: [null, null, 0], ...included }),
  missingLeftOut: _makeCount({ values: [null, null, 0] }),
  tie: _makeCount({ values: [4, -2, 4, -2, null, null], ...included }),
  sixGroups: _makeCount({ values: [3, 1, null, -4, 2, 100], ...included }),
  sixAlike: _makeCount({ values: [4, 4, 4, 4, 4, 4] }),
  threeAndThree: _makeCount({ values: [7, 0, 7, 0, 7, 0] }),
  threeAndTwo: _makeCount({ values: [0, 0, 0, 1, 2] }),
  sum: _makeCount({
    values: [2, 4, 4, null],
    rule: "sum",
    labels: { ...DEFAULT_INPUT.labels, unit: "kits" },
  }),
  first: _makeCount({ values: [null, 4, 2], rule: "first" }),
  mean: _makeCount({ values: [0, 1, 1, null], rule: "mean" }),
  withoutCalculation: { ...DEFAULT_INPUT, showCalculation: false },
} satisfies Record<string, Input>;
