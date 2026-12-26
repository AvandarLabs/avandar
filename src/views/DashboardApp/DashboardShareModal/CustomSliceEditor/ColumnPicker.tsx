import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier";
import { prop } from "@avandar/utils";
import { Stack } from "@mantine/core";
import { ColumnCheckboxList } from "@/views/DashboardApp/DashboardShareModal/CustomSliceEditor/ColumnCheckboxList";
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

function _getMissingColumns({
  dataset,
  sliceColumns,
}: Readonly<{
  dataset: PublishSliceDataset;
  sliceColumns: readonly string[];
}>): Array<[string, string]> {
  const availableColumnNames = new Set(
    dataset.columns.map(({ name }) => {
      return foldSqlIdentifier(name);
    }),
  );
  return Array.from(
    sliceColumns.reduce((missing, name) => {
      const normalizedName = foldSqlIdentifier(name);
      if (
        !availableColumnNames.has(normalizedName) &&
        !missing.has(normalizedName)
      ) {
        missing.set(normalizedName, name);
      }
      return missing;
    }, new Map<string, string>()),
  );
}

/** Chooses which of the dataset's columns the published slice carries. */
export function ColumnPicker(props: Readonly<Props>): ReactNode {
  const { dataset, setColumns, slice } = props;
  const missingColumns = _getMissingColumns({
    dataset,
    sliceColumns: slice.columns,
  });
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
      <ColumnCheckboxList {...props} missingColumns={missingColumns} />
    </Stack>
  );
}
