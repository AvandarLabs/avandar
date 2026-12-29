import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { BoundaryRegroupingEffect } from "../BoundaryRegroupingEffect";
import { DEFAULT_INPUT, fixtures } from "../BoundaryRegroupingEffect.fixtures";
import { inputSchema, type Input } from "../BoundaryRegroupingEffect.schema";
import { propNotEq } from "@avandar/utils";

/** Draws the preset under every theme its tests use. */
export const groupingStage = makeCardStage<Input>({
  presetId: "boundary-regrouping-effect",
  Preset: BoundaryRegroupingEffect,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

const dense = fixtures[2].input;

/** Inputs by the story each one tells. */
export const GROUPING_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense,
  changed: fixtures[3].input,
  unicode: fixtures[4].input,
  /** The changed counts as rates: 7 of 26 beside 0 of 2. */
  changedRates: { ...fixtures[3].input, measure: "normalized" },
  /** No middle cell, two zones against three, and IDs used in both. */
  holedGrid: {
    ...DEFAULT_INPUT,
    cells: dense.cells
      .filter(propNotEq("id", "4"))
      .map((cell, index) => {
        return {
          ...cell,
          label: `Cell ${String.fromCharCode(65 + index)}`,
          records: index + 1,
          population: 10 * (1 + (index % 3)),
        };
      }),
    groupings: [
      {
        label: "Two service areas",
        zones: [
          {
            id: "a",
            label: "Top and left",
            cellIds: ["0", "1", "2", "3", "6"],
          },
          { id: "b", label: "Bottom right", cellIds: ["5", "7", "8"] },
        ],
      },
      {
        label: "Three service areas",
        zones: [
          { id: "a", label: "Top row", cellIds: ["0", "1", "2"] },
          { id: "b", label: "Right side", cellIds: ["5", "8"] },
          { id: "c", label: "Bottom left", cellIds: ["3", "6", "7"] },
        ],
      },
    ],
  },
} satisfies Record<string, Input>;
