import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";

/**
 * Whether filters left no rows. A number then reads one row that holds no
 * value, as a sum of nothing does. A value that cannot be shown as a number,
 * or a column that is not there, is something else.
 */
export function isNothingForChoice({
  state,
  block,
  scope,
}: Readonly<{
  state: GadgetFrameState;
  block: DataPageDocument.GadgetBlock;
  scope: BlockFilterScope;
}>): boolean {
  if (scope.applied.length > 0) {
    if (state.kind === "empty") {
      return true;
    }
    if (
      block.kind === "number" &&
      state.kind === "ready" &&
      state.result.type === "rows"
    ) {
      const row = state.result.rows.data[0];
      if (row) {
        const { valueColumn } = block.settings as NumberGadgetSettings;
        const values =
          valueColumn === undefined ? Object.values(row) : [row[valueColumn]];
        return (
          values.length > 0 &&
          values.every((value) => {
            return value === null;
          })
        );
      }
      return true;
    }
  }
  return false;
}
