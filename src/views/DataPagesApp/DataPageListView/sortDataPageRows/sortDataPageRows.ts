import { DataPageTypes } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageListSearch } from "../DataPageListSearch";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";

/** Filters and orders page list rows according to the address controls. */
export function sortDataPageRows(options: {
  rows: readonly DataPageRow[];
  search: DataPageListSearch;
  locale: string;
}): DataPageRow[] {
  const { rows, search, locale } = options;
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  const byNewest = (a: DataPageRow, b: DataPageRow): number => {
    return Date.parse(b.lastEditedAt) - Date.parse(a.lastEditedAt);
  };
  const byTitle = (a: DataPageRow, b: DataPageRow): number => {
    if (a.title === "" || b.title === "") {
      return Number(a.title === "") - Number(b.title === "") || byNewest(a, b);
    }
    const direction = search.order === "desc" ? -1 : 1;
    return direction * collator.compare(a.title, b.title) || byNewest(a, b);
  };
  const compare = {
    title: byTitle,
    edited: (a: DataPageRow, b: DataPageRow): number => {
      return search.order === "asc" ? byNewest(b, a) : byNewest(a, b);
    },
    usual: (a: DataPageRow, b: DataPageRow): number => {
      return Number(b.isMine) - Number(a.isMine) || byNewest(a, b);
    },
  }[search.sort ?? "usual"];
  return rows.filter((row) => {
    return search.type === undefined || row.dataPage.pageType === search.type;
  }).sort(compare);
}

/** Counts the types available to page list filters in the chooser's order. */
export function getDataPageTypeCounts(rows: readonly DataPageRow[]): Array<{ type: DataPageType; count: number }> {
  return DataPageTypes.flatMap((type) => {
    const count = rows.filter((row) => row.dataPage.pageType === type).length;
    return count === 0 ? [] : [{ type, count }];
  });
}
