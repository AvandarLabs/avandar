import { FilterChip } from "./FilterChip";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterBarProps } from "./FilterBar.types";
import type { Dispatch, ReactNode, SetStateAction } from "react";

type Props = Pick<FilterBarProps, "data" | "onChoose" | "editing"> & {
  filter: DataPageDocument.Filter;
  test: FilterTest | undefined;
  openId: string | undefined;
  setOpenId: Dispatch<SetStateAction<string | undefined>>;
  announceChoice: (
    filter: DataPageDocument.Filter,
    test: FilterTest | undefined,
  ) => void;

  /** Called once this chip's filter is removed, and the chip with it. */
  onRemoved: () => void;
};

/** One chip of the page's filters, of which one at a time is open. */
export function BarFilterChip({
  filter,
  test,
  data,
  openId,
  setOpenId,
  onChoose,
  announceChoice,
  editing,
  onRemoved,
}: Readonly<Props>): ReactNode {
  return (
    <FilterChip
      filter={filter}
      test={test}
      saidTest={test}
      data={data}
      isOpen={openId === filter.id}
      onOpenChange={(isOpen) => {
        setOpenId((current) => {
          const closed = current === filter.id ? undefined : current;
          return isOpen ? filter.id : closed;
        });
      }}
      onChoose={
        onChoose &&
        ((nextTest) => {
          announceChoice(filter, nextTest);
          onChoose(filter.id, nextTest);
        })
      }
      editing={
        editing && {
          onChange: editing.onChange,
          onRemove: () => {
            setOpenId(undefined);
            editing.onRemove(filter.id);
            onRemoved();
          },
        }
      }
    />
  );
}
