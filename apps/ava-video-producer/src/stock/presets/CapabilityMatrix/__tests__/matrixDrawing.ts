import {
  BUILT_IN_THEMES,
  readStock,
  type StockDrawing,
} from "../../../graphics-data/DataPipeline/__tests__/stockDrawing";
import { DEFAULT_INPUT, fixtures } from "../CapabilityMatrix.fixtures";
import type { Input } from "../CapabilityMatrix.schema";
import { propEq } from "@avandar/utils";

const STATES = ["included", "absent", "conditional", "unknown"] as const;

/** Five rows and three options, whose cells are authored in another order. */
export const REORDERED_INPUT: Input = {
  ...DEFAULT_INPUT,
  options: ["north", "south", "west"].map((id) => {
    return { id, label: `Site ${id}` };
  }),
  capabilities: Array.from({ length: 5 }, (_, row) => {
    return {
      id: `row-${row}`,
      label: `Service ${row + 1}`,
      cells: ["west", "north", "south"].map((optionId, index) => {
        const state = STATES[(row + index) % 4];
        return {
          optionId,
          state,
          note: state === "conditional" ? "By request" : "",
        };
      }),
    };
  }),
  focus: { kind: "column", id: "west" },
};

/** Two rows, as a film shows them. */
export const TWO_ROWS_INPUT: Input = {
  ...DEFAULT_INPUT,
  capabilities: DEFAULT_INPUT.capabilities.slice(1),
};

/** The inputs every beat is checked with. */
export const MATRIX_INPUTS: ReadonlyArray<readonly [string, Input]> = [
  ["default", DEFAULT_INPUT],
  [
    "changed",
    fixtures.find(propEq("id", "changed"))!.input,
  ],
  ["two rows", TWO_ROWS_INPUT],
  ["reordered", REORDERED_INPUT],
  [
    "plain",
    {
      ...REORDERED_INPUT,
      showNotes: false,
      focus: { kind: "none", id: "" },
    },
  ],
];

/** Draws and reads one frame of the preset. */
export function readMatrix({
  frame,
  input = DEFAULT_INPUT,
  extreme = BUILT_IN_THEMES[0],
}: Readonly<{
  frame: number;
  input?: Input;
  extreme?: (typeof BUILT_IN_THEMES)[number];
}>): StockDrawing {
  return readStock({
    request: { preset: "capability-matrix", input },
    frame,
    extreme,
  });
}

/** Opacity of every row, from the top. */
export function getRowOpacities(drawing: Readonly<StockDrawing>): number[] {
  return drawing.all("[data-capability]").map(drawing.opacity);
}
