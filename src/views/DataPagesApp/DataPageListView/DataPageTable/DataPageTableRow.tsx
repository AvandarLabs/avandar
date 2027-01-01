import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import { DataPageRowMenu } from "../DataPageRowMenu/DataPageRowMenu";
import { formatLastEdited } from "../formatLastEdited/formatLastEdited";
import { DataPageTableEditedCell } from "./DataPageTableEditedCell";
import css from "./DataPageTableRow.module.css";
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
}: Readonly<Pick<Props, "row" | "showType" | "offlineStatus" | "pageType">>) {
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
        : undefined;
  const shared = row.isMine ? undefined : t`Shared with you`;
  const edited = formatLastEdited({ value: row.lastEditedAt, i18n });
  const hasText = (fact: string | undefined): fact is string => {
    return Boolean(fact);
  };
  const facts = [dataPage.description, shared, offline].filter(hasText);
  const mobileFacts = [
    showType ? `${t`Type`}: ${type}` : undefined,
    visibility,
    edited,
    shared,
    offline,
  ].filter(hasText);
  return { type, visibility, edited, facts, mobileFacts };
}

/** A page link and its visibility, edit date and offline facts. */
export function DataPageTableRow(props: Readonly<Props>): ReactNode {
  const { row, workspaceSlug, showType } = props;
  const { type, visibility, edited, facts, mobileFacts } = useRowFacts(props);
  return (
    <tr
      role="row"
      className={css.dataPageTableRow}
      data-has-facts={facts.length > 0}
    >
      <DataPageTableTitleCell
        row={row}
        workspaceSlug={workspaceSlug}
        facts={facts}
        mobileFacts={mobileFacts}
      />
      {showType ? (
        <td role="cell" className={css.dataPageTableRowDetail}>
          {type}
        </td>
      ) : null}
      <td role="cell" className={css.dataPageTableRowDetail}>
        {visibility}
      </td>
      <DataPageTableEditedCell
        edited={edited}
        workspaceSlug={workspaceSlug}
        pageId={row.dataPage.id}
        editedAt={row.lastEditedAt}
      />
      <td role="cell" className={css.dataPageTableRowActions}>
        <DataPageRowMenu
          row={row}
          workspaceSlug={workspaceSlug}
          pageType={props.pageType}
          isChangingType={props.isChangingType}
          onChangeType={props.onChangeType}
        />
      </td>
    </tr>
  );
}
