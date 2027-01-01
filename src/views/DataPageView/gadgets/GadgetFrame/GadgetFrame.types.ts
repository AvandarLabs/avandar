import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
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

  /** The page's filters, which the block's lines and settings speak of. */
  filters?: readonly DataPageDocument.Filter[];

  /** What the block's own chips show. Absent: where its own filters start. */
  choices?: FilterChoices;

  /**
   * Makes or clears a choice, of a page filter or of one of the block's own.
   * Absent where nothing can be chosen.
   */
  onChoose?: (filterId: string, test: FilterTest | undefined) => void;

  /** Changes a filter itself. Absent except for an author who can edit. */
  onChangeFilter?: (filter: DataPageDocument.Filter) => void;
};
