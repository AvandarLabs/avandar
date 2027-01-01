import { DataPageTypes } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageListSearch } from "../DataPageListSearch/DataPageListSearch";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";

function _byNewest({
  a,
  b,
}: Readonly<{ a: DataPageRow; b: DataPageRow }>): number {
  return Date.parse(b.lastEditedAt) - Date.parse(a.lastEditedAt);
}

/** Filters and orders page list rows according to the address controls. */
export function sortDataPageRows(options: {
  rows: readonly DataPageRow[];
  search: DataPageListSearch;
  locale: string;
  displayedTypes?: ReadonlyMap<DataPage.Id, DataPageType>;
}): DataPageRow[] {
  const { rows, search, locale, displayedTypes } = options;
  const collator = new Intl.Collator(locale, {
    numeric: true,
    sensitivity: "base",
  });
  const byTitle = (a: DataPageRow, b: DataPageRow): number => {
    if (a.title === "" || b.title === "") {
      return (
        Number(a.title === "") - Number(b.title === "") || _byNewest({ a, b })
      );
    }
    const direction = search.order === "desc" ? -1 : 1;
    return (
      direction * collator.compare(a.title, b.title) || _byNewest({ a, b })
    );
  };
  const compare = {
    title: byTitle,
    edited: (a: DataPageRow, b: DataPageRow): number => {
      return search.order === "asc"
        ? _byNewest({ a: b, b: a })
        : _byNewest({ a, b });
    },
    usual: (a: DataPageRow, b: DataPageRow): number => {
      return Number(b.isMine) - Number(a.isMine) || _byNewest({ a, b });
    },
  }[search.sort ?? "usual"];
  return rows
    .filter(({ dataPage }) => {
      // Keep a row in its saved filter until refresh so the menu keeps focus.
      return (
        search.type === undefined ||
        dataPage.pageType === search.type ||
        displayedTypes?.get(dataPage.id) === search.type
      );
    })
    .sort(compare);
}

/** Counts the types available to page list filters in the chooser's order. */
export function getDataPageTypeCounts({
  rows,
  displayedTypes,
}: Readonly<{
  rows: readonly DataPageRow[];
  displayedTypes?: ReadonlyMap<DataPage.Id, DataPageType>;
}>): Array<{ type: DataPageType; count: number }> {
  return DataPageTypes.flatMap((type) => {
    const numPagesOfType = rows.filter(({ dataPage }) => {
      return (displayedTypes?.get(dataPage.id) ?? dataPage.pageType) === type;
    }).length;
    return numPagesOfType === 0 ? [] : [{ type, count: numPagesOfType }];
  });
}
