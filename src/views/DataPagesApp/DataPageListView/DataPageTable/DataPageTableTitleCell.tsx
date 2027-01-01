import { TruncatedText } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Link, linkOptions } from "@tanstack/react-router";
import css from "./DataPageTable.module.css";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { ReactNode } from "react";

type Props = {
  row: DataPageRow;
  workspaceSlug: string;
  facts: ReadonlyArray<string | null | undefined>;
  mobileFacts: ReadonlyArray<string | null | undefined>;
};

/** Displays the page title and its compact list details. */
export function DataPageTableTitleCell({
  row,
  workspaceSlug,
  facts,
  mobileFacts,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const pageLink = linkOptions({
    to: "/$workspaceSlug/dashboards/edit/$dataPageId",
    params: { workspaceSlug, dataPageId: row.dataPage.id },
    draggable: false,
  });

  return (
    <td role="cell" className={css.titleCell}>
      <Link {...pageLink} className={css.title} data-untitled={!row.title}>
        <TruncatedText className={css.titleText} inherit>
          {row.title || t`Untitled page`}
        </TruncatedText>
      </Link>
      {facts.length ? (
        <div className={css.facts}>{facts.join(" · ")}</div>
      ) : null}
      <div className={css.mobileFacts}>{mobileFacts.join(" · ")}</div>
    </td>
  );
}
