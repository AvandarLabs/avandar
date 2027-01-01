import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import css from "./DataPageTableControls.module.css";
import { DataPageTableMobileSort } from "./DataPageTableMobileSort";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageListSearch } from "../DataPageListSearch/DataPageListSearch";
import type { ReactNode } from "react";

type Props = {
  counts: Array<{ type: DataPageType; count: number }>;
  search: DataPageListSearch;
  onSearch: (change: Partial<DataPageListSearch>) => void;
};

/**
 * Updates list search settings, for example when someone filters by page type
 * or picks a sort order on a phone.
 */
export function DataPageTableControls({
  counts,
  search,
  onSearch,
}: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  return (
    <div className={css.dataPageTableControls}>
      {counts.length > 1 ? (
        <Select
          label={t`Type`}
          value={search.type ?? ""}
          allowDeselect={false}
          data={[
            { value: "", label: t`All types` },
            ...counts.map(({ type, count }) => {
              const typeLabel = i18n._(getLabelFromDataPageType(type));
              return { value: type, label: `${typeLabel} (${count})` };
            }),
          ]}
          onChange={(value) => {
            return onSearch({
              type: (value || undefined) as DataPageType | undefined,
            });
          }}
        />
      ) : null}
      <DataPageTableMobileSort search={search} onSearch={onSearch} />
    </div>
  );
}
