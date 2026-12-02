import { Group } from "@mantine/core";
import { DatasetColumnPickerGroups } from "@/components/datasetColumnPicker/DatasetColumnPickerGroups";
import { DatasetColumnPickerToc } from "@/components/datasetColumnPicker/DatasetColumnPickerToc";
import { useDatasetColumnPicker } from "@/components/datasetColumnPicker/useDatasetColumnPicker";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { SegmentedControlProps } from "@avandar/ui";

type Props = {
  /** The IDs of the datasets that we can select columns from */
  datasetIds: readonly DatasetId[];
  value?: DatasetColumn.Id;
  defaultValue?: DatasetColumn.Id;
  onChange?: (value: DatasetColumn.Id) => void;

  /** The IDs of the columns to exclude from the list */
  excludeColumns?: readonly DatasetColumn.Id[];
  segmentedControlProps?: Omit<SegmentedControlProps<DatasetColumn.Id>, "data">;
};

/**
 * A list of columns from local datasets that can be selected with a
 * segmented control.
 *
 * Columns are grouped by dataset and, by default, this also renders
 * a table of contents to also make it easy to scroll from one
 * dataset's list to another.
 *
 * Only one column can be selected at a time.
 */
export function DatasetColumnPickerList({
  datasetIds,
  defaultValue,
  value,
  onChange,
  excludeColumns,
  segmentedControlProps,
}: Props): JSX.Element {
  const picker = useDatasetColumnPicker({
    datasetIds,
    defaultValue,
    value,
    onChange,
    excludeColumns,
  });

  return (
    <Group align="flex-start" style={{ position: "relative" }}>
      <DatasetColumnPickerToc
        datasets={picker.datasets}
        activeDatasetHeading={picker.activeDatasetHeading}
        onSelectDataset={picker.onSelectDatasetToc}
      />
      <DatasetColumnPickerGroups
        datasetColumnItems={picker.datasetColumnItems}
        controlledValue={picker.controlledValue}
        onChange={picker.setSelectedValue}
        scrollViewportRef={picker.scrollViewportRef}
        datasetHeadingRefs={picker.datasetHeadingRefs}
        onScrollPositionChange={picker.onScrollPositionChange}
        segmentedControlProps={segmentedControlProps}
      />
    </Group>
  );
}
