import { useLingui } from "@lingui/react/macro";
import { Link, linkOptions } from "@tanstack/react-router";
import { clsx } from "clsx";
import css from "./DataPageTable.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = {
  edited: string;
  editedAt: string;
  workspaceSlug: string;
  pageId: DataPage.Id;
};

/** Shows the edit age and lets the user open the page from the date cell. */
export function DataPageTableEditedCell({
  edited,
  editedAt,
  workspaceSlug,
  pageId,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const date = new Date(editedAt);
  const pageLink = linkOptions({
    to: "/$workspaceSlug/dashboards/edit/$dataPageId",
    params: { workspaceSlug, dataPageId: pageId },
    draggable: false,
  });
  return (
    <td
      role="cell"
      className={clsx(css.detail, css.dateCell)}
      title={
        Number.isNaN(date.getTime())
          ? undefined
          : date.toLocaleString(i18n.locale)
      }
    >
      {edited}
      {/* The date cell shows the timestamp across its pointer target. */}
      <Link
        {...pageLink}
        className={css.dateLink}
        aria-hidden="true"
        tabIndex={-1}
      />
    </td>
  );
}
