import { TruncatedText } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import { DataPageRowMenu } from "../DataPageRowMenu/DataPageRowMenu";
import { useChangeDataPageTypeAction } from "../DataPageRowMenu/useChangeDataPageTypeAction";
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
  onTypeChanged: (pageType: DataPageType) => void;
};

/** A page link and its visibility, edit date and offline facts. */
export function DataPageTableRow({ row, workspaceSlug, showType, offlineStatus, onTypeChanged }: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const { dataPage } = row;
  const { pageType, isChanging, changeType } = useChangeDataPageTypeAction({
    dataPage,
    onTypeChanged,
  });
  const type = i18n._(getLabelFromDataPageType(pageType));
  const visibility = dataPage.visibility === "public" ? t`Public` : dataPage.visibility === "workspace" ? t`Published to workspace` : t`Not published`;
  const offline = offlineStatus === "full" ? t`Offline ready` : offlineStatus === "partial" ? t`Partially offline` : null;
  const shared = row.isMine ? null : t`Shared with you`;
  const edited = formatLastEdited(row.lastEditedAt, i18n);
  const facts = [dataPage.description, shared, offline].filter(Boolean);
  const mobileFacts = [showType ? `${t`Type`}: ${type}` : null, visibility, edited, shared, offline].filter(Boolean);
  const date = new Date(row.lastEditedAt);

  return (
    <tr role="row" className={css.row} data-has-facts={facts.length > 0}>
      <td role="cell" className={css.titleCell}>
        <Link className={css.title} to="/$workspaceSlug/dashboards/edit/$dataPageId" params={{ workspaceSlug, dataPageId: dataPage.id }}>
          <TruncatedText inherit>{row.title || t`Untitled page`}</TruncatedText>
        </Link>
        {facts.length ? <div className={css.facts}>{facts.join(" · ")}</div> : null}
        <div className={css.mobileFacts}>{mobileFacts.join(" · ")}</div>
      </td>
      {showType ? <td role="cell" className={css.detail}>{type}</td> : null}
      <td role="cell" className={css.detail}>{visibility}</td>
      <td role="cell" className={css.detail} title={Number.isNaN(date.getTime()) ? undefined : date.toLocaleString(i18n.locale)}>{edited}</td>
      <td role="cell" className={css.actions}>
        <DataPageRowMenu
          row={row}
          workspaceSlug={workspaceSlug}
          pageType={pageType}
          isChangingType={isChanging}
          onChangeType={changeType}
        />
      </td>
    </tr>
  );
}
