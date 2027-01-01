import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import { DataPageRowMenu } from "../DataPageRowMenu/DataPageRowMenu";
import { formatLastEdited } from "../formatLastEdited";
import css from "./DataPageTable.module.css";
import { DataPageTableEditedCell } from "./DataPageTableEditedCell";
import { DataPageTableTitleCell } from "./DataPageTableTitleCell";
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

function useRowFacts({
  row,
  showType,
  offlineStatus,
  pageType,
}: Readonly<Props>) {
  const { t, i18n } = useLingui();
  const { dataPage } = row;
  const type = i18n._(getLabelFromDataPageType(pageType));
  const visibility =
    dataPage.visibility === "public"
      ? t`Public`
      : dataPage.visibility === "workspace"
        ? t`Published to workspace`
        : t`Not published`;
  const offline =
    offlineStatus === "full"
      ? i18n._(msg({ message: "Offline ready", context: "Data page list" }))
      : offlineStatus === "partial"
        ? i18n._(
            msg({ message: "Partially offline", context: "Data page list" }),
          )
        : null;
  const shared = row.isMine ? null : t`Shared with you`;
  const edited = formatLastEdited(row.lastEditedAt, i18n);
  const facts = [dataPage.description, shared, offline].filter(Boolean);
  const mobileFacts = [
    showType ? `${t`Type`}: ${type}` : null,
    visibility,
    edited,
    shared,
    offline,
  ].filter(Boolean);
  return { type, visibility, edited, facts, mobileFacts };
}

/** A page link and its visibility, edit date and offline facts. */
export function DataPageTableRow(props: Readonly<Props>): ReactNode {
  const { row, workspaceSlug, showType, pageType } = props;
  const { dataPage } = row;
  const { type, visibility, edited, facts, mobileFacts } = useRowFacts(props);
  return (
    <tr role="row" className={css.row} data-has-facts={facts.length > 0}>
      <DataPageTableTitleCell
        row={row}
        workspaceSlug={workspaceSlug}
        facts={facts}
        mobileFacts={mobileFacts}
      />
      {showType ? (
        <td role="cell" className={css.detail}>
          {type}
        </td>
      ) : null}
      <td role="cell" className={css.detail}>
        {visibility}
      </td>
      <DataPageTableEditedCell
        edited={edited}
        workspaceSlug={workspaceSlug}
        pageId={dataPage.id}
        editedAt={row.lastEditedAt}
      />
      <td role="cell" className={css.actions}>
        <DataPageRowMenu
          row={row}
          workspaceSlug={workspaceSlug}
          pageType={pageType}
          isChangingType={props.isChangingType}
          onChangeType={props.onChangeType}
        />
      </td>
    </tr>
  );
}
