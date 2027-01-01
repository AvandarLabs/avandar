import { TruncatedText } from "@avandar/ui";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Link, linkOptions } from "@tanstack/react-router";
import { clsx } from "clsx";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import { DataPageRowMenu } from "../DataPageRowMenu/DataPageRowMenu";
import { formatLastEdited } from "../formatLastEdited";
import css from "./DataPageTable.module.css";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { ReactNode } from "react";

type Props = {
  row: DataPageRow;
  workspaceSlug: string;
  showType: boolean;
  offlineStatus: "none" | "partial" | "full";
  pageType: DataPageType;
  isChangingType: boolean;
  onChangeType: (pageType: DataPageType) => void;
};

/** A page link and its visibility, edit date and offline facts. */
export function DataPageTableRow(props: Readonly<Props>): ReactNode {
  const { row, workspaceSlug, showType, offlineStatus, pageType, isChangingType, onChangeType } = props;
  const { t, i18n } = useLingui();
  const { dataPage } = row;
  const type = i18n._(getLabelFromDataPageType(pageType));
  const visibility = dataPage.visibility === "public" ? t`Public` : dataPage.visibility === "workspace" ? t`Published to workspace` : t`Not published`;
  const offline = offlineStatus === "full"
    ? i18n._(msg({ message: "Offline ready", context: "Data page list" }))
    : offlineStatus === "partial"
    ? i18n._(msg({ message: "Partially offline", context: "Data page list" }))
    : null;
  const shared = row.isMine ? null : t`Shared with you`;
  const edited = formatLastEdited(row.lastEditedAt, i18n);
  const facts = [dataPage.description, shared, offline].filter(Boolean);
  const mobileFacts = [showType ? `${t`Type`}: ${type}` : null, visibility, edited, shared, offline].filter(Boolean);
  const date = new Date(row.lastEditedAt);
  const pageLink = linkOptions({
    to: "/$workspaceSlug/dashboards/edit/$dataPageId",
    params: { workspaceSlug, dataPageId: dataPage.id },
    draggable: false,
  });

  return (
    <tr role="row" className={css.row} data-has-facts={facts.length > 0}>
      <td role="cell" className={css.titleCell}>
        <Link {...pageLink} className={css.title} data-untitled={!row.title}>
          <TruncatedText className={css.titleText} inherit>{row.title || t`Untitled page`}</TruncatedText>
        </Link>
        {facts.length ? <div className={css.facts}>{facts.join(" · ")}</div> : null}
        <div className={css.mobileFacts}>{mobileFacts.join(" · ")}</div>
      </td>
      {showType ? <td role="cell" className={css.detail}>{type}</td> : null}
      <td role="cell" className={css.detail}>{visibility}</td>
      <td role="cell" className={clsx(css.detail, css.dateCell)} title={Number.isNaN(date.getTime()) ? undefined : date.toLocaleString(i18n.locale)}>
        {edited}
        {/* The timestamp is available across the date cell's pointer target. */}
        <Link {...pageLink} className={css.dateLink} aria-hidden="true" tabIndex={-1} />
      </td>
      <td role="cell" className={css.actions}>
        <DataPageRowMenu
          row={row}
          workspaceSlug={workspaceSlug}
          pageType={pageType}
          isChangingType={isChangingType}
          onChangeType={onChangeType}
        />
      </td>
    </tr>
  );
}
