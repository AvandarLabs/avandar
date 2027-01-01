import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Select } from "@mantine/core";
import { IconArrowDown, IconArrowUp } from "@tabler/icons-react";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import css from "./DataPageTable.module.css";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { DataPageListSearch } from "../DataPageListSearch";
import type { ReactNode } from "react";

type Props = {
  counts: Array<{ type: DataPageType; count: number }>;
  search: DataPageListSearch;
  onSearch: (change: Partial<DataPageListSearch>) => void;
};

/** The address-backed type filter and phone sort controls. */
export function DataPageTableControls({ counts, search, onSearch }: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const order = search.order ?? (search.sort === "edited" ? "desc" : "asc");
  const nextOrder = order === "asc" ? "desc" : "asc";
  return (
    <div className={css.controls}>
      {counts.length > 1 ? (
        <Select
          label={t`Type`}
          value={search.type ?? ""}
          allowDeselect={false}
          data={[
            { value: "", label: t`All types` },
            ...counts.map(({ type, count }) => ({
              value: type,
              label: `${i18n._(getLabelFromDataPageType(type))} (${count})`,
            })),
          ]}
          onChange={(value) => onSearch({ type: (value || undefined) as DataPageType | undefined })}
        />
      ) : null}
      <div className={css.mobileSort}>
        <Select
          label={t`Sort by`}
          value={search.sort ?? ""}
          allowDeselect={false}
          data={[
            { value: "", label: t`Usual order` },
            { value: "title", label: t`Title` },
            { value: "edited", label: t`Last edited` },
          ]}
          onChange={(value) => onSearch({
            sort: (value || undefined) as DataPageListSearch["sort"],
            order: value === "title" ? "asc" : value === "edited" ? "desc" : undefined,
          })}
        />
        {search.sort ? (
          <ActionIcon
            variant="subtle"
            color="neutral"
            aria-label={nextOrder === "asc" ? t`Ascending` : t`Descending`}
            onClick={() => onSearch({ sort: search.sort, order: nextOrder })}
          >
            {order === "asc" ? <IconArrowUp size={16} /> : <IconArrowDown size={16} />}
          </ActionIcon>
        ) : null}
      </div>
    </div>
  );
}
