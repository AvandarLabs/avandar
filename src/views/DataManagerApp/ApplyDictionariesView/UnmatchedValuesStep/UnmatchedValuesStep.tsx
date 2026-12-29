import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { isConvertingPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import { UnmatchedStepBody } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/UnmatchedStepBody";
import { UnmatchedValuesFooter } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/UnmatchedValuesFooter";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  columns: readonly DatasetColumn.T[];
  flow: ApplyFlow;
  lookups: ApplyLookups;
  /** The preview drawer, between the body and the footer. */
  preview: ReactNode;
};

/**
 * The Unmatched values step: every value of a picked column that its code
 * list does not hold, with its rows and how to resolve it. Converted
 * columns can keep, map, add, or empty a value; reference columns can leave
 * it unlabeled or add it to the list.
 */
export function UnmatchedValuesStep(props: Readonly<Props>): ReactNode {
  const canEditDictionaries = useHasPermission(
    "data_sources__can_edit_dictionaries",
  );
  const isConverting = Object.values(props.flow.state.picks).some(
    isConvertingPick,
  );
  return (
    <>
      <AppViewBody>
        <UnmatchedStepBody
          columns={props.columns}
          flow={props.flow}
          lookups={props.lookups}
          canEditDictionaries={canEditDictionaries}
        />
      </AppViewBody>
      {props.preview}
      <UnmatchedValuesFooter
        isConverting={isConverting}
        isLinkedDataset={props.flow.targets?.isLinkedDataset ?? false}
        dispatch={props.flow.dispatch}
      />
    </>
  );
}
