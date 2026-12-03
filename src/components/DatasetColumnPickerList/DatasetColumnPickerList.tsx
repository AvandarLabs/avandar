import { Group } from "@mantine/core";
import { DatasetColumnPickerGroups } from "@/components/DatasetColumnPickerList/DatasetColumnPickerGroups";
import { DatasetColumnPickerToc } from "@/components/DatasetColumnPickerList/DatasetColumnPickerToc";
import { useDatasetColumnPicker } from "@/components/DatasetColumnPickerList/useDatasetColumnPicker";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { SegmentedControlProps } from "@avandar/ui";

type Props = {
  /** The IDs of the datasets that we can select columns from */
  datasetIds: readonly Dataset.Id[];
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
