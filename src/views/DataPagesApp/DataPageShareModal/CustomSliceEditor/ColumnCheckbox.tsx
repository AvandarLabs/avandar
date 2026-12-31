import { Trans } from "@lingui/react/macro";
import { Badge, Checkbox, Group, Text } from "@mantine/core";
import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { ReactNode } from "react";

type Props = {
  columnName: string;
  dataType: AvaDataType.T | undefined;
  isQueried: boolean;
  isSelected: boolean;
  selectedColumns: readonly string[];
  setColumns: (columns: readonly string[]) => void;
};

/** One selectable column in the slice's column picker. */
export function ColumnCheckbox({
  columnName,
  dataType,
  isQueried,
  isSelected,
  selectedColumns,
  setColumns,
}: Readonly<Props>): ReactNode {
  return (
    <Checkbox
      label={
        <Group gap={6}>
          <Text size="sm">{columnName}</Text>
          {dataType === undefined ? (
            <Badge size="xs" variant="light" color="yellow">
              <Trans>no longer in this dataset</Trans>
            </Badge>
          ) : (
            <Badge size="xs" variant="outline" color="neutral">
              {dataType}
            </Badge>
          )}
          {isQueried ? (
            <Badge size="xs" variant="light" color="teal">
              <Trans>queried</Trans>
            </Badge>
          ) : null}
        </Group>
      }
      checked={isSelected}
      onChange={(event) => {
        const normalizedName = foldSqlIdentifier(columnName);
        const otherColumns = selectedColumns.filter((name) => {
          return foldSqlIdentifier(name) !== normalizedName;
        });
        setColumns(
          event.currentTarget.checked
            ? [...otherColumns, columnName]
            : otherColumns,
        );
      }}
    />
  );
}
