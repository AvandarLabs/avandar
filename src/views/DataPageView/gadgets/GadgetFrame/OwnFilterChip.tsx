import { FilterChip } from "@/views/DataPageView/page/filters/FilterBar/FilterChip";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

type Props = {
  filter: DataPageDocument.Filter;
  test: FilterTest | undefined;
  saidTest: FilterTest | undefined;
  data: GadgetDataSource;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Absent on a page that cannot be edited: the chip only says what is. */
  onChoose?: (filterId: string, test: FilterTest | undefined) => void;
  /** Author only. */
  editing?: {
    onChange: (filter: DataPageDocument.Filter) => void;
    onRemove: (filterId: string) => void;
  };
};

/** The small chip of one of a block's own filters. */
export function OwnFilterChip({
  filter,
  onChoose,
  editing,
  ...chipProps
}: Readonly<Props>): ReactNode {
  return (
    <FilterChip
      {...chipProps}
      isCompact
      filter={filter}
      onChoose={
        onChoose &&
        ((test) => {
          onChoose(filter.id, test);
        })
      }
      editing={
        editing && {
          onChange: editing.onChange,
          onRemove: () => {
            editing.onRemove(filter.id);
          },
        }
      }
    />
  );
}
