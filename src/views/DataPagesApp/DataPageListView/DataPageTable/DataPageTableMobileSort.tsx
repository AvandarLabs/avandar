import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Select } from "@mantine/core";
import { IconArrowDown, IconArrowUp } from "@tabler/icons-react";
import css from "./DataPageTableMobileSort.module.css";
import type { DataPageListSearch } from "../DataPageListSearch/DataPageListSearch";
import type { ReactNode } from "react";

type Props = {
  search: DataPageListSearch;
  onSearch: (change: Partial<DataPageListSearch>) => void;
};

function _makeMobileSortHandler(
  onSearch: Props["onSearch"],
): (value: string | null) => void {
  return (value) => {
    return onSearch({
      sort: (value || undefined) as DataPageListSearch["sort"],
      order:
        value === "title" ? "asc" : value === "edited" ? "desc" : undefined,
    });
  };
}

/** Presents the address-backed sort controls on narrow layouts. */
export function DataPageTableMobileSort({
  search,
  onSearch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const order = search.order ?? (search.sort === "edited" ? "desc" : "asc");
  const nextOrder = order === "asc" ? "desc" : "asc";
  const directionLabel = nextOrder === "asc" ? t`Ascending` : t`Descending`;
  const selectSort = _makeMobileSortHandler(onSearch);
  return (
    <div className={css.dataPageTableMobileSort}>
      <Select
        label={t`Sort by`}
        value={search.sort ?? ""}
        allowDeselect={false}
        data={[
          { value: "", label: t`Usual order` },
          { value: "title", label: t`Title` },
          { value: "edited", label: t`Last edited` },
        ]}
        onChange={selectSort}
      />
      {search.sort ? (
        <ActionIcon
          variant="subtle"
          color="neutral"
          aria-label={directionLabel}
          onClick={() => {
            return onSearch({ sort: search.sort, order: nextOrder });
          }}
        >
          {order === "asc" ? (
            <IconArrowUp size={16} />
          ) : (
            <IconArrowDown size={16} />
          )}
        </ActionIcon>
      ) : null}
    </div>
  );
}
