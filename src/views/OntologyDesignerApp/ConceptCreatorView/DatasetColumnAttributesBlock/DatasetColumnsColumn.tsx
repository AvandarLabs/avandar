import { prop } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Divider, Stack, Text } from "@mantine/core";
import { DatasetColumnPickerList } from "@/components/DatasetColumnPickerList/DatasetColumnPickerList";
import type { DatasetWithColumns } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

type Props = {
  allDatasets: readonly DatasetWithColumns[] | undefined;
  addedColumns: DatasetColumn.Id[];
  onSelectDatasetColumn: (id: DatasetColumn.Id | undefined) => void;
};

/**
 * Available dataset columns column rendered in `DatasetColumnTransferPanel`.
 */
export function DatasetColumnsColumn({
  allDatasets,
  addedColumns,
  onSelectDatasetColumn,
}: Readonly<Props>): JSX.Element {
  return (
    <Stack gap="xs">
      <Text size="xs" c="neutral.7" tt="uppercase" lts="0.1em">
        <Trans>Dataset columns</Trans>
      </Text>
      <Divider />
      <DatasetColumnPickerList
        datasetIds={allDatasets?.map(prop("id")) ?? []}
        onChange={onSelectDatasetColumn}
        excludeColumns={addedColumns}
      />
    </Stack>
  );
}
