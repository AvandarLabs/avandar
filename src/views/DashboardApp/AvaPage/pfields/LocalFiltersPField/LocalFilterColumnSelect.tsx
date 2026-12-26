import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { getQueryColumnIdFromQueryResultColumnName } from "$/models/queries/QueryResultColumnBindings/getQueryColumnIdFromQueryResultColumnName/getQueryColumnIdFromQueryResultColumnName";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type {
  LegacyLocalFilter,
  LocalFilter,
} from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { ReactNode } from "react";

type Props = {
  columns: readonly QueryResult.ColumnWithId[];
  filter: LocalFilter | LegacyLocalFilter;
  onUpdate: (changes: Partial<LocalFilter | LegacyLocalFilter>) => void;
};

/** Renders the target column selector for one local filter editor. */
export function LocalFilterColumnSelect({
  columns,
  filter,
  onUpdate,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const value =
    "columnId" in filter
      ? filter.columnId
      : (getQueryColumnIdFromQueryResultColumnName({
          name: filter.columnName,
          columns,
        }) ?? null);

  return (
    <Select
      size="xs"
      label={t`Column`}
      data={columns.map((column) => {
        return { value: column.id, label: column.name };
      })}
      value={value}
      allowDeselect={false}
      onChange={(selectedId) => {
        const column = columns.find((candidate) => {
          return candidate.id === selectedId;
        });
        if (column) {
          onUpdate(
            "columnId" in filter
              ? { columnId: column.id }
              : { columnName: column.name },
          );
        }
      }}
    />
  );
}
