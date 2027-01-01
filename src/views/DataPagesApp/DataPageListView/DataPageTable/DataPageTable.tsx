import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { getDataPageTypeCounts, sortDataPageRows } from "../sortDataPageRows/sortDataPageRows";
import { DataPageTableControls } from "./DataPageTableControls";
import { DataPageTableRow } from "./DataPageTableRow";
import css from "./DataPageTable.module.css";
import type { DataPageListSearch } from "../DataPageListSearch";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { ReactNode } from "react";

type Props = {
  rows: DataPageRow[];
  workspaceSlug: string;
  search: DataPageListSearch;
  onSearch: (change: Partial<DataPageListSearch>) => void;
  getOfflineStatus: (row: DataPageRow) => "none" | "partial" | "full";
};

/** Workspace pages and address-backed ordering and filtering controls. */
export function DataPageTable({ rows, workspaceSlug, search, onSearch, getOfflineStatus }: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  const counts = getDataPageTypeCounts(rows);
  const showType = counts.length > 1;
  const visible = sortDataPageRows({ rows, search, locale: i18n.locale });
  const sortOrder = (key: "title" | "edited"): "asc" | "desc" => search.order ?? (key === "title" ? "asc" : "desc");
  const sort = (key: "title" | "edited"): void => {
    const order = search.sort === key ? (sortOrder(key) === "asc" ? "desc" : "asc") : (key === "title" ? "asc" : "desc");
    onSearch({ sort: key, order });
  };
  const sortState = (key: "title" | "edited"): "ascending" | "descending" | undefined => {
    if (search.sort !== key) return undefined;
    return sortOrder(key) === "asc" ? "ascending" : "descending";
  };
  return (
    <div className={css.root}>
      <DataPageTableControls counts={counts} search={search} onSearch={onSearch} />
      {visible.length === 0 ? (
        <div><p><Trans>No pages of this type</Trans></p><Button variant="subtle" onClick={() => onSearch({ type: undefined })}><Trans>Show all pages</Trans></Button></div>
      ) : (
        <table role="table" className={css.table} data-types={showType}>
          <thead role="rowgroup"><tr role="row" className={css.head}>
            <th role="columnheader" aria-label={t`Title`} aria-sort={sortState("title")}><button onClick={() => sort("title")}><Trans>Title</Trans>{search.sort === "title" ? (sortOrder("title") === "desc" ? " ↓" : " ↑") : null}</button></th>
            {showType ? <th role="columnheader"><Trans>Type</Trans></th> : null}
            <th role="columnheader"><Trans>Who can see it</Trans></th>
            <th role="columnheader" aria-label={t`Last edited`} aria-sort={sortState("edited")}><button onClick={() => sort("edited")}><Trans>Last edited</Trans>{search.sort === "edited" ? (sortOrder("edited") === "asc" ? " ↑" : " ↓") : null}</button></th>
          </tr></thead>
          <tbody role="rowgroup">{visible.map((row) => <DataPageTableRow key={row.dataPage.id} row={row} workspaceSlug={workspaceSlug} showType={showType} offlineStatus={getOfflineStatus(row)} />)}</tbody>
        </table>
      )}
    </div>
  );
}
