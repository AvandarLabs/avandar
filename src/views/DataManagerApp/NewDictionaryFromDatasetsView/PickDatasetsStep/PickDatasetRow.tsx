import { Table } from "@mantine/core";
import { useId } from "react";
import { PickDatasetCheckbox } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/PickDatasetsStep/PickDatasetCheckbox";
import { PickDatasetDetailCells } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/PickDatasetsStep/PickDatasetDetailCells";
import { PickDatasetNameCell } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/PickDatasetsStep/PickDatasetNameCell";
import css from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/PickDatasetsStep/PickDatasetsStep.module.css";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  columnCount: number;
  isPicked: boolean;
  /**
   * Shown picked and cannot be unpicked, such as a dataset a crosswalk
   * already holds.
   */
  isLocked?: boolean;
  /** Why the dataset is locked, shown under its name when it is. */
  lockedReason?: ReactNode;
  /**
   * Why the dataset cannot be picked. When set, the row shows unpicked and
   * disabled, with this under the name.
   */
  unavailableReason?: ReactNode;
  onToggle: (datasetId: Dataset.Id) => void;
};

/**
 * One dataset on the Pick step. Clicking anywhere on the row picks it. The
 * checkbox stays the keyboard and screen reader control, and its own click
 * does not reach the row, so one click is one toggle. A locked row shows as
 * picked and does nothing on click. An unavailable row shows its reason and
 * does nothing on click. Either reason, when given, is shown under the name
 * and describes the checkbox.
 */
export function PickDatasetRow({
  dataset,
  columnCount,
  isPicked,
  isLocked = false,
  lockedReason,
  unavailableReason,
  onToggle,
}: Readonly<Props>): ReactNode {
  const noteId = useId();
  const isUnavailable = unavailableReason !== undefined;
  const isDisabled = isLocked || isUnavailable;
  const note = isUnavailable ? unavailableReason : lockedReason;
  const toggle = (): void => {
    onToggle(dataset.id);
  };
  return (
    <Table.Tr
      className={css.pickDatasetRow}
      data-locked={isDisabled || undefined}
      onClick={() => {
        if (!isDisabled) {
          toggle();
        }
      }}
    >
      <Table.Td>
        <PickDatasetCheckbox
          datasetName={dataset.name}
          isChecked={!isUnavailable && (isPicked || isLocked)}
          isDisabled={isDisabled}
          noteId={note ? noteId : undefined}
          onToggle={toggle}
        />
      </Table.Td>
      <PickDatasetNameCell
        name={dataset.name}
        isDimmed={isUnavailable}
        noteId={noteId}
        note={note}
      />
      <PickDatasetDetailCells dataset={dataset} columnCount={columnCount} />
    </Table.Tr>
  );
}
