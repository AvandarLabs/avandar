import { Trans } from "@lingui/react/macro";
import { Center, Loader, ScrollArea } from "@mantine/core";
import { PickDatasetsTable } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/PickDatasetsStep/PickDatasetsTable";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = {
  isLoading: boolean;
  datasets: readonly Dataset.T[];
  columnCounts: ReadonlyMap<Dataset.Id, number>;
  pickedIds: readonly Dataset.Id[];
  inCrosswalkIds: readonly Dataset.Id[];
  onToggle: (datasetId: Dataset.Id) => void;
};

/**
 * The modal's list: a loader while reading, then the datasets to pick. A
 * dataset with no columns cannot form a layout, so it is shown disabled
 * with the reason.
 */
export function AddableDatasetsList(props: Readonly<Props>): ReactNode {
  const noColumnIds = props.datasets
    .filter((dataset) => {
      return props.columnCounts.get(dataset.id) === 0;
    })
    .map(prop("id"));
  if (props.isLoading) {
    return (
      <Center py="xl">
        <Loader size="sm" />
      </Center>
    );
  }
  return (
    <ScrollArea.Autosize mah="60vh">
      <PickDatasetsTable
        datasets={props.datasets}
        columnCounts={props.columnCounts}
        pickedDatasetIds={props.pickedIds}
        lockedDatasetIds={props.inCrosswalkIds}
        lockedReason={<Trans>Already in this crosswalk</Trans>}
        unavailableDatasetIds={noColumnIds}
        unavailableReason={<Trans>This dataset has no columns yet.</Trans>}
        emptyMessage={<Trans>There are no datasets you can add.</Trans>}
        onToggle={props.onToggle}
      />
    </ScrollArea.Autosize>
  );
}
