import { useRef, useState } from "react";
import { DataPageFilters } from "@/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { AddFilterButton } from "@/views/DataPageView/page/filters/AddFilterButton/AddFilterButton";
import { FilterBarChips } from "./FilterBarChips";
import { ResetFiltersButton } from "./ResetFiltersButton";
import type { FilterBarProps } from "./FilterBar.types";
import type { ComponentProps, ReactNode } from "react";

type Props = FilterBarProps &
  Pick<ComponentProps<typeof FilterBarChips>, "announceChoice" | "onExpand"> &
  Pick<ComponentProps<typeof ResetFiltersButton>, "announceReset"> & {
    /** Whether there is data that a new filter could be about. */
    canAdd: boolean;
    isExpanded: boolean;
    isFocused: boolean;
  };

/** What the bar holds: its chips, and the buttons that act on them. */
export function FilterBarItems({
  canAdd,
  isExpanded,
  isFocused,
  announceReset,
  maxLines,
  ...props
}: Readonly<Props>): ReactNode {
  const { data, editing, reset } = props;
  const [openId, setOpenId] = useState<string>();
  const addButton = useRef<HTMLButtonElement>(null);
  return (
    <>
      <FilterBarChips
        {...props}
        maxLines={isExpanded ? undefined : maxLines}
        isFocused={isFocused}
        reserveReset={!!(props.reserveReset || props.reset)}
        openId={openId}
        setOpenId={setOpenId}
        onRemoved={() => {
          addButton.current?.focus();
        }}
      />
      {canAdd && editing ? (
        <AddFilterButton
          ref={addButton}
          data={data}
          getSources={editing.getSources}
          onAdd={(filter) => {
            const [target] = filter.targets;
            const { filters } = props;
            const kept = DataPageFilters.findByTarget({ filters, target });
            if (!kept) {
              editing.onAdd(filter);
            }
            setOpenId((kept ?? filter).id);
          }}
        />
      ) : null}
      {reset ? (
        <ResetFiltersButton {...reset} announceReset={announceReset} />
      ) : null}
    </>
  );
}
