import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

/** What the filter bar is given, by the editor or by a published page. */
export type FilterBarProps = Readonly<{
  filters: readonly DataPageDocument.Filter[];
  choices: FilterChoices;
  data: GadgetDataSource;
  /** Absent when the chips only display choices on a read-only page. */
  onChoose?: (filterId: string, test: FilterTest | undefined) => void;
  /** Shown when some choice can be undone. "Clear filters" or "Reset". */
  reset?: { label: "clear" | "reset"; onReset: () => void };
  /** Reserve a place for Reset when it may appear while the bar has focus. */
  reserveReset?: boolean;
  /** Author only. Absent in the reader. */
  editing?: {
    onAdd: (filter: DataPageDocument.Filter) => void;
    onChange: (filter: DataPageDocument.Filter) => void;
    onRemove: (filterId: string) => void;
    /** Lists a dataset once for each block that reads it. */
    getSources: () => GadgetSources;
  };
  /** Two on a phone. The rest sits behind "3 more". Absent: all lines. */
  maxLines?: 2;
  /** How many blocks could not follow one filter, for the announcement. */
  countUnfollowed: (choices: FilterChoices, filterId: string) => number;
}>;
