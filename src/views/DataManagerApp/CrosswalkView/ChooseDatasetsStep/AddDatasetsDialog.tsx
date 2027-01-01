import { AddDatasetsModal } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/AddDatasetsModal/AddDatasetsModal";
import type { CrosswalkStepProps } from "@/views/DataManagerApp/CrosswalkView/CrosswalkStepBody";
import type { ReactNode } from "react";

type Props = Pick<CrosswalkStepProps, "flow" | "catalog"> & {
  isOpen: boolean;
  onClose: () => void;
};

/**
 * The Add datasets modal wired to the flow: adding dispatches
 * `datasets_added` for the newly picked datasets and closes the modal.
 */
export function AddDatasetsDialog(props: Readonly<Props>): ReactNode {
  const { flow, catalog } = props;
  return (
    <AddDatasetsModal
      isOpen={props.isOpen}
      draft={flow.state.draft}
      context={catalog.context}
      isCatalogLoading={catalog.isLoading}
      isAddDisabled={flow.isSaving}
      onAdd={(datasetIds) => {
        flow.dispatch({
          type: "datasets_added",
          datasetIds,
          context: catalog.context,
        });
        props.onClose();
      }}
      onClose={props.onClose}
    />
  );
}
