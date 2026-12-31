import { useState } from "react";
import { FilterBarFrame } from "./FilterBarFrame";
import { FilterBarItems } from "./FilterBarItems";
import { useAnnouncement } from "./useAnnouncement";
import type { FilterBarProps } from "./FilterBar.types";
import type { ReactNode } from "react";

/**
 * The filters under a page's title, which stay in sight while it scrolls. The
 * editor and published pages both use it.
 */
export function FilterBar(props: FilterBarProps): ReactNode {
  const { filters, choices, editing, maxLines, countUnfollowed } = props;
  const [isExpanded, setIsExpanded] = useState(false);
  const { announcement, announceChoice, announceReset } = useAnnouncement({
    filters,
    choices,
    countUnfollowed,
  });
  const hasFilters = filters.length > 0;
  const canAdd = !!editing && editing.getSources().datasetIds.length > 0;
  if (!hasFilters && !canAdd) {
    return null;
  }
  return (
    <FilterBarFrame
      hasFilters={hasFilters}
      isLimited={!!maxLines && !isExpanded}
      announcement={announcement}
    >
      <FilterBarItems
        {...props}
        canAdd={canAdd}
        isExpanded={isExpanded}
        onExpand={() => {
          setIsExpanded(true);
        }}
        announceChoice={announceChoice}
        announceReset={announceReset}
      />
    </FilterBarFrame>
  );
}
