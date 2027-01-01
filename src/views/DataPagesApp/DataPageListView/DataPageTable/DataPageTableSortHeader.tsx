import { useLingui } from "@lingui/react/macro";
import type { DataPageListSearch } from "../DataPageListSearch/DataPageListSearch";
import type { ReactNode } from "react";

type Props = {
  sortKey: "title" | "edited";
  search: DataPageListSearch;
  onSearch: (change: Partial<DataPageListSearch>) => void;
};

/** A desktop table heading that toggles its sort order. */
export function DataPageTableSortHeader({
  sortKey,
  search,
  onSearch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const label = sortKey === "title" ? t`Title` : t`Last edited`;
  const active = search.sort === sortKey;
  const initialOrder = sortKey === "title" ? "asc" : "desc";
  const order = search.order ?? initialOrder;
  const nextOrder = active ? (order === "asc" ? "desc" : "asc") : initialOrder;
  return (
    <th
      role="columnheader"
      aria-label={label}
      aria-sort={
        active ? (order === "asc" ? "ascending" : "descending") : undefined
      }
    >
      <button
        onClick={() => {
          onSearch({ sort: sortKey, order: nextOrder });
        }}
      >
        {label}
        {active ? (order === "asc" ? " ↑" : " ↓") : null}
      </button>
    </th>
  );
}
