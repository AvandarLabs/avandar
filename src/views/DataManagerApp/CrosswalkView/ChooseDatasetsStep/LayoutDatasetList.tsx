import { useRef } from "react";
import css from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/ChooseDatasetsStep.module.css";
import { LayoutDatasetItem } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/LayoutDatasetItem";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { ReactNode, RefObject } from "react";

type Props = {
  layout: CrosswalkDraft.Layout;
  datasetsById: ReadonlyMap<string, CrosswalkLayout.Dataset>;
  onRemoveDataset: (datasetId: Dataset.Id) => void;
  toggleRef: RefObject<HTMLButtonElement | null>;
};

type GetFocusTargetOptions = {
  datasetIds: readonly Dataset.Id[];
  removedId: Dataset.Id;
  removeButtons: ReadonlyMap<string, HTMLButtonElement>;
  toggleButton: HTMLButtonElement | null;
};

/**
 * Where focus goes when a dataset is removed: the next dataset's Remove
 * button, else the previous one's, else the layout's Datasets toggle.
 */
function _getFocusTarget(
  options: Readonly<GetFocusTargetOptions>,
): HTMLElement | null {
  const index = options.datasetIds.indexOf(options.removedId);
  const neighborId =
    options.datasetIds[index + 1] ?? options.datasetIds[index - 1];
  return (
    (neighborId ? options.removeButtons.get(neighborId) : undefined) ??
    options.toggleButton
  );
}

/** An opened layout's datasets, each with its own Remove button. */
export function LayoutDatasetList(props: Readonly<Props>): ReactNode {
  const removeButtonsRef = useRef(new Map<string, HTMLButtonElement>());
  const remove = (datasetId: Dataset.Id): void => {
    // Focus moves before the dataset leaves, so it never falls to the page.
    _getFocusTarget({
      datasetIds: props.layout.datasetIds,
      removedId: datasetId,
      removeButtons: removeButtonsRef.current,
      toggleButton: props.toggleRef.current,
    })?.focus();
    props.onRemoveDataset(datasetId);
  };
  return (
    <ul className={css.layoutDatasetList}>
      {props.layout.datasetIds.map((datasetId) => {
        return (
          <LayoutDatasetItem
            key={datasetId}
            datasetName={props.datasetsById.get(datasetId)?.name ?? ""}
            registerButton={(button) => {
              if (button) {
                removeButtonsRef.current.set(datasetId, button);
              } else {
                removeButtonsRef.current.delete(datasetId);
              }
            }}
            onRemove={() => {
              remove(datasetId);
            }}
          />
        );
      })}
    </ul>
  );
}
