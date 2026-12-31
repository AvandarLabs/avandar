import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

type PageFilters = DataPageDocument.GadgetBlock["pageFilters"];

/**
 * What a block's `pageFilters` becomes when one page filter is turned on or off
 * for it. Undefined means that it follows them all.
 */
export function followPageFilter({
  pageFilters,
  filterId,
  isFollowed,
  filterIds,
}: Readonly<{
  pageFilters: PageFilters;
  filterId: string;
  isFollowed: boolean;

  /** Every page filter, to name the others when all were turned off. */
  filterIds: readonly string[];
}>): PageFilters {
  if (pageFilters === "none" && !isFollowed) {
    return pageFilters;
  }
  const turnedOff =
    pageFilters === "none" ? filterIds : (pageFilters?.except ?? []);
  const others = turnedOff.filter((id) => {
    return id !== filterId;
  });
  const except = isFollowed ? others : [...others, filterId];
  return except.length > 0 ? { except: [...except] } : undefined;
}
