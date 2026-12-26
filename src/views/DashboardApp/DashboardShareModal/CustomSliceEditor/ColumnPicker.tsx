import { prop } from "@avandar/utils";
import { ScrollArea, Stack } from "@mantine/core";
import { ColumnCheckbox } from "@/views/DashboardApp/DashboardShareModal/CustomSliceEditor/ColumnCheckbox";
import { ColumnPickerHeader } from "@/views/DashboardApp/DashboardShareModal/CustomSliceEditor/ColumnPickerHeader";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

type Props = {
  dataset: PublishSliceDataset;
  queriedColumnNames: ReadonlySet<string>;
  selectedColumnNames: ReadonlySet<string>;
  setColumns: (columns: readonly string[]) => void;
  slice: Extract<PublishSliceConfig.T, { mode: "custom" }>;
};

/** Chooses which of the dataset's columns the published slice carries. */
export function ColumnPicker(props: Readonly<Props>): ReactNode {
  const { dataset, queriedColumnNames, selectedColumnNames, setColumns, slice } =
    props;
  const availableColumnNames = new Set(dataset.columns.map(({ name }) => {
    return name.toLowerCase();
  }));
  const missingColumns = new Map<string, string>();
  for (const name of slice.columns) {
    const normalizedName = name.toLowerCase();
    if (!availableColumnNames.has(normalizedName) && !missingColumns.has(normalizedName)) {
      missingColumns.set(normalizedName, name);
    }
  }
  return (
    <Stack gap={6}>
      <ColumnPickerHeader
        isQueriedOnlyDisabled={dataset.queriedColumns.length === 0}
        onSelectAll={() => {
          setColumns(dataset.columns.map(prop("name")));
        }}
        onSelectQueried={() => {
          setColumns([...dataset.queriedColumns]);
        }}
      />
      <ScrollArea.Autosize mah={200}>
        <Stack gap={2}>
          {Array.from(missingColumns, ([normalizedName, columnName]) => {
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
            const normalizedName = column.name.toLowerCase();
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
    </Stack>
  );
}
