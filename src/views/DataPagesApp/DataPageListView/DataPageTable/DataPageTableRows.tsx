import css from "./DataPageTable.module.css";
import { DataPageTableHead } from "./DataPageTableHead";
import { DataPageTableRow } from "./DataPageTableRow";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageListSearch } from "../DataPageListSearch";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { ReactNode } from "react";

type Props = {
  visible: readonly DataPageRow[];
  workspaceSlug: string;
  search: DataPageListSearch;
  showType: boolean;
  displayedTypes: ReadonlyMap<DataPage.Id, DataPageType>;
  pendingTypes: ReadonlyMap<DataPage.Id, DataPageType>;
  changeType: (dataPage: DataPage.T, pageType: DataPageType) => void;
  onSearch: (change: Partial<DataPageListSearch>) => void;
  getOfflineStatus: (row: DataPageRow) => "none" | "partial" | "full";
};

/** Renders the visible pages with their column headings. */
export function DataPageTableRows(props: Readonly<Props>): ReactNode {
  const { visible, workspaceSlug, showType, search, onSearch } = props;
  return (
    <table role="table" className={css.table} data-types={showType}>
      <DataPageTableHead
        search={search}
        onSearch={onSearch}
        showType={showType}
      />
      <tbody role="rowgroup">
        {visible.map((row) => {
          return (
            <DataPageTableRow
              key={row.dataPage.id}
              row={row}
              workspaceSlug={workspaceSlug}
              showType={showType}
              offlineStatus={props.getOfflineStatus(row)}
              pageType={
                props.displayedTypes.get(row.dataPage.id) ??
                row.dataPage.pageType
              }
              isChangingType={props.pendingTypes.has(row.dataPage.id)}
              onChangeType={(pageType) => {
                return props.changeType(row.dataPage, pageType);
              }}
            />
          );
        })}
      </tbody>
    </table>
  );
}
