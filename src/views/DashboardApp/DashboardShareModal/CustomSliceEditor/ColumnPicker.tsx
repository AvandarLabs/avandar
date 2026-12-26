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
  const { dataset, queriedColumnNames, selectedColumnNames, setColumns } =
    props;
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
          {dataset.columns.map((column) => {
            return (
              <ColumnCheckbox
                key={column.id}
                column={column}
                isQueried={queriedColumnNames.has(column.name)}
                isSelected={selectedColumnNames.has(column.name)}
                selectedColumns={props.slice.columns}
                setColumns={setColumns}
              />
            );
          })}
        </Stack>
      </ScrollArea.Autosize>
    </Stack>
  );
}
