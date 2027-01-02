import { useCallback, useState } from "react";
import { FilterBarFrame } from "./FilterBarFrame";
import { FilterBarItems } from "./FilterBarItems";
import { useAnnouncement } from "./useAnnouncement";
import type { FilterBarProps } from "./FilterBar.types";
import type { ReactNode } from "react";

/**
 * The filters under a page's title, which stay in sight while it scrolls. The
 * editor and published pages both use it.
 */
export function FilterBar({
  filters,
  choices,
  editing,
  maxLines,
  countUnfollowed,
  ...itemsProps
}: FilterBarProps): ReactNode {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const onLeave = useCallback(() => {
    setIsFocused(false);
    setIsExpanded(false);
  }, []);
  const { announcement, announceChoice, announceReset } = useAnnouncement({
    filters,
    choices,
    countUnfollowed,
  });
  const hasFilters = filters.length > 0;
  const canAdd = !!editing && editing.getSources().datasetIds.length > 0;
  if (!hasFilters && !canAdd && !itemsProps.reset) {
    return null;
  }
  return (
    <FilterBarFrame
      hasFilters={hasFilters}
      isLimited={!!maxLines && !isExpanded}
      announcement={announcement}
      onFocusChange={maxLines ? setIsFocused : undefined}
      onLeave={isExpanded ? onLeave : undefined}
    >
      <FilterBarItems
        {...itemsProps}
        {...{ filters, choices, editing, maxLines, countUnfollowed }}
        canAdd={canAdd}
        isExpanded={isExpanded}
        isFocused={isFocused}
        onExpand={() => {
          setIsExpanded(true);
        }}
        announceChoice={announceChoice}
        announceReset={announceReset}
      />
    </FilterBarFrame>
  );
}
