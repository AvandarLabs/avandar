import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Select } from "@mantine/core";
import { Link } from "@tanstack/react-router";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import { getDataPageTypeCounts, sortDataPageRows } from "../sortDataPageRows/sortDataPageRows";
import { formatLastEdited } from "../formatLastEdited";
import css from "./DataPageTable.module.css";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageListSearch } from "../DataPageListSearch";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { ReactNode } from "react";

type Props = { rows: DataPageRow[]; workspaceSlug: string; search: DataPageListSearch; onSearch: (change: Partial<DataPageListSearch>) => void; getOfflineStatus: (row: DataPageRow) => "none" | "partial" | "full" };

/** Workspace pages and address-backed ordering and filtering controls. */
export function DataPageTable({ rows, workspaceSlug, search, onSearch, getOfflineStatus }: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const counts = getDataPageTypeCounts(rows);
  const showType = counts.length > 1 || search.type !== undefined;
  const visible = sortDataPageRows({ rows, search, locale: i18n.locale });
  const sort = (key: "title" | "edited"): void => {
    const initial = key === "title" ? "asc" : "desc";
    const order = search.sort === key ? (search.order === "asc" ? "desc" : "asc") : initial;
    onSearch({ sort: key, order });
  };
  const sortState = (key: "title" | "edited"): "ascending" | "descending" | undefined => search.sort === key ? (search.order === "asc" ? "ascending" : "descending") : undefined;
  return <div className={css.root}>
    <div className={css.controls}>
      {showType && counts.length > 1 ? <Select label={t`Type`} value={search.type ?? ""} allowDeselect={false} data={[{ value: "", label: t`All types` }, ...counts.map(({ type, count }) => ({ value: type, label: `${i18n._(getLabelFromDataPageType(type))} (${count})` }))]} onChange={(value) => onSearch({ type: (value || undefined) as DataPageType | undefined })} /> : null}
      <div className={css.mobileSort}><Select label={t`Sort by`} value={search.sort ?? ""} allowDeselect={false} data={[{ value: "", label: t`Usual order` }, { value: "title", label: t`Title` }, { value: "edited", label: t`Last edited` }]} onChange={(value) => onSearch({ sort: (value || undefined) as DataPageListSearch["sort"], order: value === "title" ? "asc" : value === "edited" ? "desc" : undefined })} /></div>
    </div>
    {visible.length === 0 ? <div><p><Trans>No pages of this type</Trans></p><Button variant="subtle" onClick={() => onSearch({ type: undefined })}><Trans>Show all pages</Trans></Button></div> : <table role="table" className={css.table} data-types={showType}>
      <thead role="rowgroup"><tr role="row" className={css.head}>
        <th role="columnheader" aria-sort={sortState("title")}><button onClick={() => sort("title")}><Trans>Title</Trans>{search.sort === "title" ? (search.order === "desc" ? " ↓" : " ↑") : null}</button></th>
        {showType ? <th role="columnheader"><Trans>Type</Trans></th> : null}
        <th role="columnheader"><Trans>Who can see it</Trans></th>
        <th role="columnheader" aria-sort={sortState("edited")}><button onClick={() => sort("edited")}><Trans>Last edited</Trans>{search.sort === "edited" ? (search.order === "asc" ? " ↑" : " ↓") : null}</button></th>
      </tr></thead><tbody role="rowgroup">{visible.map((row) => {
        const { dataPage } = row;
        const status = getOfflineStatus(row);
        const type = i18n._(getLabelFromDataPageType(dataPage.pageType));
        const visibility = dataPage.visibility === "public" ? t`Public` : dataPage.visibility === "workspace" ? t`Published to workspace` : t`Not published`;
        const facts = [dataPage.description, !row.isMine ? t`Shared with you` : null, status === "full" ? t`Offline ready` : status === "partial" ? t`Partially offline` : null].filter(Boolean);
        const mobileFacts = [showType ? `${t`Type`}: ${type}` : null, visibility, formatLastEdited(row.lastEditedAt, i18n), !row.isMine ? t`Shared with you` : null, status === "full" ? t`Offline ready` : status === "partial" ? t`Partially offline` : null].filter(Boolean);
        return <tr role="row" className={css.row} key={dataPage.id}>
          <td role="cell" className={css.titleCell}><Link className={css.title} to="/$workspaceSlug/dashboards/edit/$dataPageId" params={{ workspaceSlug, dataPageId: dataPage.id }}>{row.title || t`Untitled page`}</Link>{facts.length ? <div className={css.facts}>{facts.map((fact, index) => <span key={index}>{index ? " · " : ""}{fact}</span>)}</div> : null}<div className={css.mobileFacts}>{mobileFacts.join(" · ")}</div></td>
          {showType ? <td role="cell" className={css.detail}>{type}</td> : null}<td role="cell" className={css.detail}>{visibility}</td><td role="cell" className={css.detail} title={new Date(row.lastEditedAt).toLocaleString(i18n.locale)}>{formatLastEdited(row.lastEditedAt, i18n)}</td>
        </tr>;
      })}</tbody></table>}
  </div>;
}
