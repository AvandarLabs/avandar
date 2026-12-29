import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { StatePreservingSourceRefresh } from "../StatePreservingSourceRefresh";
import {
  DEFAULT_INPUT,
  FIXTURES,
} from "../StatePreservingSourceRefresh.fixtures";
import { inputSchema } from "../StatePreservingSourceRefresh.schema";
import type { Input } from "../StatePreservingSourceRefresh.schema";

/** Draws the preset under every theme its tests use. */
export const refreshStage = makeCardStage<Input>({
  presetId: "state-preserving-source-refresh",
  Preset: StatePreservingSourceRefresh,
  inputSchema,
  typeSteps: ["3xs", "xs", "md"],
});

const { records, sourceRows } = DEFAULT_INPUT;

/** Inputs by the story each one tells. */
export const REFRESH_INPUTS = {
  default: DEFAULT_INPUT,
  dense: FIXTURES[2].input,
  unchanged: FIXTURES[3].input,
  countOff: { ...DEFAULT_INPUT, showWriteCount: false },
  reordered: { ...DEFAULT_INPUT, sourceRows: [...sourceRows].reverse() },
  fourRows: {
    ...DEFAULT_INPUT,
    records: [
      ...records,
      { id: "d", label: "Site D", status: "Closed", assignee: "Worker M" },
    ],
    sourceRows: [{ id: "d", label: "Site D South" }, sourceRows[0]],
  },
} satisfies Record<string, Input>;
