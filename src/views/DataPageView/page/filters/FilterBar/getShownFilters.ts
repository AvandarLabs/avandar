import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterBarProps } from "./FilterBar.types";

/** How many chips fit on one line when the bar may show only some lines. */
const CHIPS_PER_LINE = 2;

type Options = Pick<FilterBarProps, "filters" | "choices" | "maxLines"> & {
  /** A chip with its popover open is always among those shown. */
  openId: string | undefined;
  /** A place kept for a Reset button that may appear. */
  reserveReset?: boolean;
  /** The visible order to keep while the bar is being used. */
  pinnedIds?: readonly string[];
};

function _findPinnedFilters({
  filters,
  pinnedIds,
}: Readonly<
  Pick<Options, "filters" | "pinnedIds">
>): DataPageDocument.Filter[] {
  return (
    pinnedIds?.flatMap((id) => {
      const filter = filters.find((item) => {
        return item.id === id;
      });
      return filter ? [filter] : [];
    }) ?? []
  );
}

/**
 * The chips to draw: every one, or those in use first within some lines, for
 * example on a phone.
 */
export function getShownFilters({
  filters,
  choices,
  maxLines,
  openId,
  reserveReset = false,
  pinnedIds,
}: Options): {
  shown: readonly DataPageDocument.Filter[];
  hiddenCount: number;
} {
  const room = maxLines
    ? maxLines * CHIPS_PER_LINE - Number(reserveReset)
    : filters.length;
  if (filters.length <= room) {
    return { shown: filters, hiddenCount: 0 };
  }
  const inUseFirst = filters.toSorted((first, second) => {
    return Number(!choices[first.id]) - Number(!choices[second.id]);
  });
  // The last place goes to the button that opens the rest.
  const pinned = _findPinnedFilters({ filters, pinnedIds });
  const shown = [
    ...pinned,
    ...inUseFirst.filter((item) => {
      return !pinned.includes(item);
    }),
  ].slice(0, room - 1);
  const hiddenOpen = inUseFirst.find(({ id }) => {
    return (
      id === openId &&
      !shown.some((item) => {
        return item.id === id;
      })
    );
  });
  if (hiddenOpen) {
    shown[shown.length - 1] = hiddenOpen;
  }
  return {
    shown,
    hiddenCount: filters.length - room + 1,
  };
}
