import type { FilterBarProps } from "./FilterBar.types";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

/** How many chips fit on one line when the bar may show only some lines. */
const CHIPS_PER_LINE = 2;

/**
 * The chips to draw: every one, or those in use first within some lines, for
 * example on a phone.
 */
export function getShownFilters({
  filters,
  choices,
  maxLines,
  openId,
}: Pick<FilterBarProps, "filters" | "choices" | "maxLines"> & {
  /** A chip with its popover open is always among those shown. */
  openId: string | undefined;
}): {
  shown: readonly DataPageDocument.Filter[];
  hiddenCount: number;
} {
  const room = maxLines ? maxLines * CHIPS_PER_LINE : filters.length;
  if (filters.length <= room) {
    return { shown: filters, hiddenCount: 0 };
  }
  const inUseFirst = filters.toSorted((first, second) => {
    return Number(!choices[first.id]) - Number(!choices[second.id]);
  });
  // The last place goes to the button that opens the rest.
  const shown = inUseFirst.slice(0, room - 1);
  const hiddenOpen = inUseFirst.slice(room - 1).find(({ id }) => {
    return id === openId;
  });
  if (hiddenOpen) {
    shown[shown.length - 1] = hiddenOpen;
  }
  return {
    shown,
    hiddenCount: filters.length - room + 1,
  };
}
