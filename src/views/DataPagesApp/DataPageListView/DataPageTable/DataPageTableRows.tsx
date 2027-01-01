import { DataPageTableHead } from "./DataPageTableHead";
import { DataPageTableRow } from "./DataPageTableRow";
import css from "./DataPageTableRows.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageListSearch } from "../DataPageListSearch/DataPageListSearch";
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
export function DataPageTableRows({
  visible,
  workspaceSlug,
  search,
  showType,
  displayedTypes,
  pendingTypes,
  changeType,
  onSearch,
  getOfflineStatus,
}: Readonly<Props>): ReactNode {
  return (
    <table role="table" className={css.dataPageTableRows} data-types={showType}>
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
              offlineStatus={getOfflineStatus(row)}
              pageType={
                displayedTypes.get(row.dataPage.id) ?? row.dataPage.pageType
              }
              isChangingType={pendingTypes.has(row.dataPage.id)}
              onChangeType={(pageType) => {
                return changeType(row.dataPage, pageType);
              }}
            />
          );
        })}
      </tbody>
    </table>
  );
}
