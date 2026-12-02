import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ComboboxItem } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  label: string;
  fields: readonly QueryResult.ColumnWithId[];
  numericOptions: readonly ComboboxItem[];
  value: QueryColumn.Id;
  onChange: (columnId: QueryColumn.Id) => void;
};

/** Select input for choosing a numeric column on a scatter or bubble series. */
export function SeriesNumericColumnSelect({
  label,
  fields,
  numericOptions,
  value,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Select
      allowDeselect={false}
      label={label}
      data={numericOptions}
      value={value}
      disabled={numericOptions.length === 0}
      placeholder={
        numericOptions.length === 0
          ? t`No numeric columns`
          : t`Select a column`
      }
      onChange={(nextColumnId) => {
        if (nextColumnId === null) {
          return;
        }
        const column = fields.find((field) => {
          return field.id === nextColumnId;
        });
        if (column) {
          onChange(column.id);
        }
      }}
    />
  );
}
