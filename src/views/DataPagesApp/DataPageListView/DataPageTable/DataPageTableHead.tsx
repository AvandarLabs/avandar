import { Trans } from "@lingui/react/macro";
import { VisuallyHidden } from "@mantine/core";
import css from "./DataPageTableHead.module.css";
import { DataPageTableSortHeader } from "./DataPageTableSortHeader";
import type { DataPageListSearch } from "../DataPageListSearch/DataPageListSearch";
import type { ReactNode } from "react";

type Props = {
  search: DataPageListSearch;
  onSearch: (change: Partial<DataPageListSearch>) => void;
  showType: boolean;
};

/** Labels page list columns and presents the desktop sort buttons. */
export function DataPageTableHead({
  search,
  onSearch,
  showType,
}: Readonly<Props>): ReactNode {
  return (
    <thead role="rowgroup">
      <tr role="row" className={css.dataPageTableHead}>
        <DataPageTableSortHeader
          sortKey="title"
          search={search}
          onSearch={onSearch}
        />
        {showType ? (
          <th role="columnheader">
            <Trans>Type</Trans>
          </th>
        ) : null}
        <th role="columnheader">
          <Trans>Who can see it</Trans>
        </th>
        <DataPageTableSortHeader
          sortKey="edited"
          search={search}
          onSearch={onSearch}
        />
        <th role="columnheader">
          <VisuallyHidden>
            <Trans>Actions</Trans>
          </VisuallyHidden>
        </th>
      </tr>
    </thead>
  );
}
