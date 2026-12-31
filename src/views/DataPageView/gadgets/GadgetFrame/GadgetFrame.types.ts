import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";

/** Inputs shared by GadgetFrame, DataFrame, and PlainFrame. */
export type GadgetFrameProps = {
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  mode: "edit" | "read" | "print";
  scope: BlockFilterScope;

  /** True while what `scope` depends on is still being read. */
  isScopeLoading?: boolean;

  /** True when what `scope` depends on could not be read. */
  hasScopeFailed?: boolean;

  /** Reads what `scope` depends on again, as part of "Try again". */
  retryScope?: () => void;
  /** Absent when the block cannot be changed, so nothing offers to. */
  onChange?: (changes: GadgetBlockChanges, burst?: string) => void;
};
