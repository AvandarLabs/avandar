import { useState } from "react";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { AddDatasetsDialog } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/AddDatasetsDialog";
import { ChooseDatasetsFooter } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/ChooseDatasetsFooter";
import { LayoutsSection } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/LayoutsSection";
import { NoDatasetsYet } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/NoDatasetsYet";
import { useSeedColumns } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/useSeedColumns/useSeedColumns";
import type { CrosswalkStepProps } from "@/views/DataManagerApp/CrosswalkView/CrosswalkStepBody";
import type { ReactNode } from "react";

/**
 * Step 1, Choose datasets: add datasets, see them grouped into layouts,
 * remove one, pick the reference layout, and Next. Next seeds the combined
 * dataset's columns from the reference the first time, saves through the
 * flow, and opens Map each dataset once the save went through. Adding,
 * removing, and changing the reference only dispatch: Next saves them.
 */
export function ChooseDatasetsStep({
  flow,
  catalog,
}: Readonly<CrosswalkStepProps>): ReactNode {
  const { draft } = flow.state;
  const [isAdding, setIsAdding] = useState(false);
  const seed = useSeedColumns({ flow, catalog });
  const hasDatasets = draft.layouts.some((layout) => {
    return layout.datasetIds.length > 0;
  });
  const openAdd = (): void => {
    setIsAdding(true);
  };
  return (
    <>
      <AppViewBody>
        {hasDatasets || (draft.hiddenLayoutCount ?? 0) > 0 ? (
          <LayoutsSection
            draft={draft}
            context={catalog.context}
            dispatch={flow.dispatch}
            onAdd={openAdd}
            isAddDisabled={flow.isSaving}
          />
        ) : (
          <NoDatasetsYet onAdd={openAdd} isAddDisabled={flow.isSaving} />
        )}
      </AppViewBody>
      <AddDatasetsDialog
        flow={flow}
        catalog={catalog}
        isOpen={isAdding}
        onClose={() => {
          setIsAdding(false);
        }}
      />
      <ChooseDatasetsFooter
        canContinue={hasDatasets && seed.isReady}
        isWorking={seed.isWorking || flow.isSaving}
        onNext={() => {
          void seed.continueToMapping();
        }}
      />
    </>
  );
}
