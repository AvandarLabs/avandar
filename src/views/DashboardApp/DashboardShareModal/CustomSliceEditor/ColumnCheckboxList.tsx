import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier";
import { ScrollArea, Stack } from "@mantine/core";
import { ColumnCheckbox } from "@/views/DashboardApp/DashboardShareModal/CustomSliceEditor/ColumnCheckbox";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

type Props = {
  dataset: PublishSliceDataset;
  missingColumns: ReadonlyArray<[string, string]>;
  queriedColumnNames: ReadonlySet<string>;
  selectedColumnNames: ReadonlySet<string>;
  setColumns: (columns: readonly string[]) => void;
  slice: Extract<PublishSliceConfig.T, { mode: "custom" }>;
};

/** Renders the scrollable list of missing and available column checkboxes. */
export function ColumnCheckboxList(props: Readonly<Props>): ReactNode {
  const {
    dataset,
    missingColumns,
    queriedColumnNames,
    selectedColumnNames,
    setColumns,
    slice,
  } = props;
  return (
    <ScrollArea.Autosize mah={200}>
      <Stack gap={2}>
        {missingColumns.map(([normalizedName, columnName]) => {
          return (
            <ColumnCheckbox
              key={normalizedName}
              columnName={columnName}
              dataType={undefined}
              isQueried={false}
              isSelected
              selectedColumns={slice.columns}
              setColumns={setColumns}
            />
          );
        })}
        {dataset.columns.map((column) => {
          const normalizedName = foldSqlIdentifier(column.name);
          return (
            <ColumnCheckbox
              key={column.id}
              columnName={column.name}
              dataType={column.dataType}
              isQueried={queriedColumnNames.has(normalizedName)}
              isSelected={selectedColumnNames.has(normalizedName)}
              selectedColumns={slice.columns}
              setColumns={setColumns}
            />
          );
        })}
      </Stack>
    </ScrollArea.Autosize>
  );
}
