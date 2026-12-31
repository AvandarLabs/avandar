import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";

/** Inputs shared by GadgetFrame, DataFrame, and PlainFrame. */
export type GadgetFrameProps = {
  block: DataPageDocument.GadgetBlock;
  data: GadgetDataSource;
  mode: "edit" | "read" | "print";
  scope: { applied: readonly AppliedFilter[]; skipped: readonly unknown[] };
  onChange?: (changes: GadgetBlockChanges, burst?: string) => void;
};
