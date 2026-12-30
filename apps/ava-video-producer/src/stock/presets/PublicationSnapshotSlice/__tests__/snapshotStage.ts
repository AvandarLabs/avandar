import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { PublicationSnapshotSlice } from "../PublicationSnapshotSlice";
import { DEFAULT_INPUT, fixtures } from "../PublicationSnapshotSlice.fixtures";
import { inputSchema } from "../PublicationSnapshotSlice.schema";
import type { Input } from "../PublicationSnapshotSlice.schema";

/** Draws the preset under every theme its tests use. */
export const snapshotStage = makeCardStage<Input>({
  presetId: "publication-snapshot-slice",
  Preset: PublicationSnapshotSlice,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

const { selection, liveEdit } = DEFAULT_INPUT;
const { table } = DEFAULT_INPUT;

/** Inputs by what each one shows. */
export const SNAPSHOT_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  changed: fixtures[3].input,
  /** One cell between cells that were not chosen, above another row. */
  oneCell: {
    ...DEFAULT_INPUT,
    selection: { rowIds: ["a"], columnIds: ["items"] },
  },
  /** Chosen columns on both sides of the notes, and the lower row alone. */
  apart: {
    ...DEFAULT_INPUT,
    table: {
      ...table,
      columns: [table.columns[0], table.columns[2], table.columns[1]],
      rows: ["a", "b", "c"].map((id, index) => {
        return { id, cells: [`Site ${index}`, "Note", `${index + 4}`] };
      }),
    },
    selection: { ...selection, rowIds: ["b"] },
    liveEdit: { ...liveEdit, rowId: "b" },
  },
} satisfies Record<string, Input>;
