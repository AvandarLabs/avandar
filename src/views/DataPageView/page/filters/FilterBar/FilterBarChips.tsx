import { useLayoutEffect, useState } from "react";
import { BarFilterChip } from "./BarFilterChip";
import { getShownFilters } from "./getShownFilters";
import { ShowMoreFiltersButton } from "./ShowMoreFiltersButton";
import type { FilterBarProps } from "./FilterBar.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  FilterBarProps,
  "filters" | "choices" | "data" | "onChoose" | "editing" | "maxLines"
> &
  Pick<
    ComponentProps<typeof BarFilterChip>,
    "openId" | "setOpenId" | "announceChoice" | "onRemoved"
  > & {
    onExpand: () => void;
    isFocused: boolean;
    reserveReset: boolean;
  };

/** The page's chips, and the button that shows those that did not fit. */
export function FilterBarChips({
  maxLines,
  onExpand,
  isFocused,
  reserveReset,
  ...chipProps
}: Readonly<Props>): ReactNode {
  const { filters, choices, openId } = chipProps;
  const [shownIds, setShownIds] = useState<string[]>([]);
  const { shown, hiddenCount } = getShownFilters({
    filters,
    choices,
    maxLines,
    openId,
    reserveReset,
    pinnedIds: isFocused ? shownIds : undefined,
  });
  useLayoutEffect(() => {
    if (!isFocused) {
      const nextIds = shown.map(({ id }) => id);
      setShownIds((current) => {
        return current.length === nextIds.length &&
          current.every((id, index) => id === nextIds[index])
          ? current
          : nextIds;
      });
    }
  }, [isFocused, shown]);
  const firstHidden = filters.find((filter) => {
    return !shown.includes(filter);
  });
  return (
    <>
      {shown.map((filter) => {
        return (
          <BarFilterChip
            {...chipProps}
            key={filter.id}
            filter={filter}
            test={choices[filter.id]}
          />
        );
      })}
      {hiddenCount > 0 ? (
        <ShowMoreFiltersButton
          hiddenCount={hiddenCount}
          firstHiddenId={firstHidden?.id}
          onExpand={onExpand}
        />
      ) : null}
    </>
  );
}
