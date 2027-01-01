import { useLingui } from "@lingui/react/macro";
import { VisuallyHidden } from "@mantine/core";
import { useState } from "react";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import { useChangeDataPageTypeAction } from "../DataPageRowMenu/useChangeDataPageTypeAction";
import {
  getDataPageTypeCounts,
  sortDataPageRows,
} from "../sortDataPageRows/sortDataPageRows";
import css from "./DataPageTable.module.css";
import { DataPageTableControls } from "./DataPageTableControls";
import { DataPageTableEmpty } from "./DataPageTableEmpty";
import { DataPageTableRows } from "./DataPageTableRows";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageListSearch } from "../DataPageListSearch/DataPageListSearch";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { ReactNode } from "react";

type Props = {
  rows: DataPageRow[];
  workspaceSlug: string;
  search: DataPageListSearch;
  onSearch: (change: Partial<DataPageListSearch>) => void;
  getOfflineStatus: (row: DataPageRow) => "none" | "partial" | "full";
};

type GetFilterCountsOptions = {
  search: DataPageListSearch;
  rows: readonly DataPageRow[];
  visible: readonly DataPageRow[];
  displayedTypes: ReturnType<
    typeof useChangeDataPageTypeAction
  >["displayedTypes"];
  counts: ReturnType<typeof getDataPageTypeCounts>;
};

function _getFilterCounts({
  search,
  rows,
  visible,
  displayedTypes,
  counts,
}: Readonly<GetFilterCountsOptions>): ReturnType<typeof getDataPageTypeCounts> {
  const activeType = search.type;
  // A merge can leave one type before the last refreshed row stops matching
  // the filter.
  return activeType !== undefined &&
    !counts.some(({ type }) => {
      return type === activeType;
    }) &&
    visible.some(({ dataPage }) => {
      return (
        dataPage.pageType === activeType && displayedTypes.has(dataPage.id)
      );
    }) &&
    (counts.length > 1 ||
      rows.some(({ dataPage }) => {
        return dataPage.pageType !== activeType;
      }))
    ? [...counts, { type: activeType, count: 0 }]
    : counts;
}

function useTypeChangeAnnouncement() {
  const { i18n } = useLingui();
  const [typeChange, setTypeChange] = useState<{
    pageType: DataPageType;
    count: number;
  }>();
  const typeLabel =
    typeChange && i18n._(getLabelFromDataPageType(typeChange.pageType));
  const announceTypeChange = (pageType: DataPageType): void => {
    setTypeChange((previous) => {
      return {
        pageType,
        count: (previous?.count ?? 0) + 1,
      };
    });
  };
  return { typeChange, typeLabel, announceTypeChange };
}

function useDataPageTableState({
  rows,
  search,
}: Readonly<{
  rows: readonly DataPageRow[];
  search: DataPageListSearch;
}>) {
  const { i18n } = useLingui();
  const { typeChange, typeLabel, announceTypeChange } =
    useTypeChangeAnnouncement();
  const { displayedTypes, pendingTypes, changeType } =
    useChangeDataPageTypeAction({
      rows,
      onTypeChanged: announceTypeChange,
    });
  const counts = getDataPageTypeCounts({ rows, displayedTypes });
  const visible = sortDataPageRows({
    rows,
    search,
    locale: i18n.locale,
    displayedTypes,
  });
  const showType =
    counts.length > 1 ||
    visible.some(({ dataPage }) => {
      return displayedTypes.has(dataPage.id);
    });
  const filterCounts = _getFilterCounts({
    search,
    rows,
    visible,
    displayedTypes,
    counts,
  });
  return {
    typeChange,
    typeLabel,
    displayedTypes,
    pendingTypes,
    changeType,
    visible,
    showType,
    filterCounts,
  };
}

/** Workspace pages and address-backed ordering and filtering controls. */
export function DataPageTable({
  rows,
  workspaceSlug,
  search,
  onSearch,
  getOfflineStatus,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const state = useDataPageTableState({ rows, search });
  const { typeChange, typeLabel, filterCounts, visible } = state;
  return (
    <div className={css.dataPageTable}>
      <VisuallyHidden role="status">
        {typeChange && typeLabel !== undefined ? (
          <span key={typeChange.count}>{t`Type changed to ${typeLabel}`}</span>
        ) : null}
      </VisuallyHidden>
      <DataPageTableControls
        counts={filterCounts}
        search={search}
        onSearch={onSearch}
      />
      {visible.length === 0 ? (
        <DataPageTableEmpty onSearch={onSearch} />
      ) : (
        <DataPageTableRows
          {...state}
          {...{ workspaceSlug, search, onSearch, getOfflineStatus }}
        />
      )}
    </div>
  );
}
