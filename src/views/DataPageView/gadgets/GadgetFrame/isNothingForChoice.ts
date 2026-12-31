import { getNumberFromResult } from "@/views/DataPageView/gadgets/NumberGadget/getNumberFromResult/getNumberFromResult";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";

/**
 * Whether filters left no rows. A number then reads one row that holds no
 * value, as a sum of nothing does.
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
  if (scope.applied.length === 0) {
    return false;
  }
  if (state.kind === "empty") {
    return true;
  }
  return (
    block.kind === "number" &&
    state.kind === "ready" &&
    state.result.type === "rows" &&
    getNumberFromResult(
      state.result.rows,
      (block.settings as NumberGadgetSettings).valueColumn,
    ) === undefined
  );
}
