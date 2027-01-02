import { Modal } from "@avandar/ui";
import { clsx } from "clsx";
import { useState } from "react";
import {
  MODAL_ROOT_Z_INDEX,
  PRODUCT_MODAL_ROOT_CLASSNAME,
} from "@/config/Theme";
import { buildSelectAllPreviewSql } from "@/views/DataExplorerApp/OpenDatasetDrawer/buildSelectAllPreviewSql";
import css from "@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModal.module.css";
import { OpenDatasetModalHeader } from "@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModalHeader";
import { OpenDatasetModalTabs } from "@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModalTabs";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { OpenDatasetInfo } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import type { DataImportTabId } from "@/views/DataManagerApp/DataImportView/DataImportTabs/DataImportTabs";
import type { Dispatch, SetStateAction } from "react";

type Props = {
  opened: boolean;
  onClose: () => void;

  /**
   * Called when the user picks (or imports) a dataset. The modal applies
   * canvas-side state updates via this callback.
   */
  onOpen: (info: OpenDatasetInfo, rawSql: string) => void;
};

type OpenDatasetModalState = {
  indicatorRemountKey: number;
  bumpIndicatorRemountKey: () => void;
  isShowingCatalog: boolean;
  setModalTabId: Dispatch<SetStateAction<"saved" | "import">>;
  setImportTabId: Dispatch<SetStateAction<DataImportTabId>>;
  onImportSaved: (dataset: Dataset.T) => void;
};

function useOpenDatasetModalState(
  onOpen: Props["onOpen"],
): OpenDatasetModalState {
  // Bumped on each modal-enter transition (see `onEntered`) to remount the
  // Tabs indicator once the modal has laid out. Only the change matters, not
  // the value, so there's no need to reset it on close.
  const [indicatorRemountKey, setIndicatorRemountKey] = useState(0);
  const [modalTabId, setModalTabId] = useState<"saved" | "import">("saved");
  const [importTabId, setImportTabId] =
    useState<DataImportTabId>("upload-view");
  // Browsing the open data catalog needs room for its three panes, so the
  // modal grows to nearly the whole viewport while the catalog is showing.
  const isShowingCatalog =
    modalTabId === "import" && importTabId === "open-data-catalog";

  const onImportSaved = (dataset: Dataset.T) => {
    onOpen(
      {
        datasetId: dataset.id,
        name: dataset.name,
        sourceType: dataset.sourceType,
      },
      buildSelectAllPreviewSql(dataset.id),
    );
  };

  return {
    indicatorRemountKey,
    bumpIndicatorRemountKey: () => {
      setIndicatorRemountKey((key) => {
        return key + 1;
      });
    },
    isShowingCatalog,
    setModalTabId,
    setImportTabId,
    onImportSaved,
  };
}

/**
 * Centered modal for opening or importing a dataset in the Data Explorer.
 * Replaces the previous bottom drawer so the flow matches other explorer
 * dialogs (overlay, focus trap, click-outside dismiss).
 */
export function OpenDatasetModal({
  opened,
  onClose,
  onOpen,
}: Props): JSX.Element {
  const state = useOpenDatasetModalState(onOpen);

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size={state.isShowingCatalog ? "100%" : "xl"}
      zIndex={MODAL_ROOT_Z_INDEX}
      classNames={{
        root: state.isShowingCatalog ? undefined : PRODUCT_MODAL_ROOT_CLASSNAME,
        title: css.modalTitle,
        body: clsx(css.modalBody, state.isShowingCatalog && css.bodyFill),
        content: state.isShowingCatalog ? css.contentFill : undefined,
      }}
      transitionProps={{ onEntered: state.bumpIndicatorRemountKey }}
      title={<OpenDatasetModalHeader />}
    >
      <OpenDatasetModalTabs
        indicatorRemountKey={state.indicatorRemountKey}
        isShowingCatalog={state.isShowingCatalog}
        onModalTabChange={state.setModalTabId}
        onImportTabChange={state.setImportTabId}
        onOpen={onOpen}
        onImportSaved={state.onImportSaved}
      />
    </Modal>
  );
}
