import { Trans, useLingui } from "@lingui/react/macro";
import { Button, VisuallyHidden } from "@mantine/core";
import { useState } from "react";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import { useChangeDataPageTypeAction } from "../DataPageRowMenu/useChangeDataPageTypeAction";
import { getDataPageTypeCounts, sortDataPageRows } from "../sortDataPageRows/sortDataPageRows";
import { DataPageTableControls } from "./DataPageTableControls";
import { DataPageTableRow } from "./DataPageTableRow";
import css from "./DataPageTable.module.css";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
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
  const [typeChange, setTypeChange] = useState<{
    pageType: DataPageType;
    count: number;
  }>();
  const typeLabel = typeChange && i18n._(getLabelFromDataPageType(typeChange.pageType));
  const announceTypeChange = (pageType: DataPageType): void => {
    setTypeChange((previous) => ({
      pageType,
      count: (previous?.count ?? 0) + 1,
    }));
  };
  const { displayedTypes, pendingTypes, changeType } = useChangeDataPageTypeAction({
    rows,
    onTypeChanged: announceTypeChange,
  });
  const counts = getDataPageTypeCounts(rows, displayedTypes);
  const visible = sortDataPageRows({
    rows,
    search,
    locale: i18n.locale,
    displayedTypes,
  });
  const showType =
    counts.length > 1 ||
    visible.some(({ dataPage }) => displayedTypes.has(dataPage.id));
  const activeType = search.type;
  // A merge can leave one type before the last refreshed row stops matching the filter.
  const filterCounts =
    activeType !== undefined &&
    !counts.some(({ type }) => type === activeType) &&
    visible.some(({ dataPage }) => {
      return dataPage.pageType === activeType && displayedTypes.has(dataPage.id);
    }) &&
    (counts.length > 1 || rows.some(({ dataPage }) => dataPage.pageType !== activeType))
      ? [...counts, { type: activeType, count: 0 }]
      : counts;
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
      <VisuallyHidden role="status">
        {typeChange && typeLabel !== undefined ? (
          <span key={typeChange.count}>{t`Type changed to ${typeLabel}`}</span>
        ) : null}
      </VisuallyHidden>
      <DataPageTableControls counts={filterCounts} search={search} onSearch={onSearch} />
      {visible.length === 0 ? (
        <div><p><Trans>No pages of this type</Trans></p><Button variant="subtle" onClick={() => onSearch({ type: undefined })}><Trans>Show all pages</Trans></Button></div>
      ) : (
        <table role="table" className={css.table} data-types={showType}>
          <thead role="rowgroup"><tr role="row" className={css.head}>
            <th role="columnheader" aria-label={t`Title`} aria-sort={sortState("title")}><button onClick={() => sort("title")}><Trans>Title</Trans>{search.sort === "title" ? (sortOrder("title") === "desc" ? " ↓" : " ↑") : null}</button></th>
            {showType ? <th role="columnheader"><Trans>Type</Trans></th> : null}
            <th role="columnheader"><Trans>Who can see it</Trans></th>
            <th role="columnheader" aria-label={t`Last edited`} aria-sort={sortState("edited")}><button onClick={() => sort("edited")}><Trans>Last edited</Trans>{search.sort === "edited" ? (sortOrder("edited") === "asc" ? " ↑" : " ↓") : null}</button></th>
            <th role="columnheader">
              <VisuallyHidden><Trans>Actions</Trans></VisuallyHidden>
            </th>
          </tr></thead>
          <tbody role="rowgroup">
            {visible.map((row) => (
              <DataPageTableRow
                key={row.dataPage.id}
                row={row}
                workspaceSlug={workspaceSlug}
                showType={showType}
                offlineStatus={getOfflineStatus(row)}
                pageType={displayedTypes.get(row.dataPage.id) ?? row.dataPage.pageType}
                isChangingType={pendingTypes.has(row.dataPage.id)}
                onChangeType={(pageType) => changeType(row.dataPage, pageType)}
              />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
