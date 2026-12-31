import { propEq } from "@avandar/utils";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { findAddedCodeConflicts } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import { SaveAsBody } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/SaveAsBody";
import { SaveFooter } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/SaveFooter";
import {
  buildSaveRequest,
  getSaveBlocker,
} from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/saveRequest";
import { useDefaultLinkedName } from "@/views/DataManagerApp/ApplyDictionariesView/useDefaultLinkedName";
import { useSaveApply } from "@/views/DataManagerApp/ApplyDictionariesView/useSaveApply";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { AddedCodeConflict } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { SaveBlocker } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/saveRequest";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ApplySaveRequest } from "@/views/DataManagerApp/ApplyDictionariesView/useSaveApply";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  columns: readonly DatasetColumn.T[];
  existingBindings: readonly DictionaryBinding.T[];
  flow: ApplyFlow;
  lookups: ApplyLookups;
  summary: string;
  preview: ReactNode;
};

/** The primary button's words for a request. */
function useSaveLabel({
  datasetName,
  request,
}: {
  datasetName: string;
  request: ApplySaveRequest | undefined;
}): string {
  const { t } = useLingui();
  switch (request?.kind) {
    case "linked":
      return t`Create linked dataset`;
    case "in_place": {
      const convertedCount = request.bindings.filter(
        propEq("mode", "convert"),
      ).length;
      return plural(convertedCount, {
        one: "Change # column",
        other: "Change # columns",
      });
    }
    case "update_linked":
      return t`Update ${datasetName}`;
    default:
      return t`Save`;
  }
}

/**
 * The save the step stands for, why it cannot be sent yet, the linked
 * dataset's name, and the first code two values add to one list.
 */
function useConvertingSave(props: Readonly<Props>): {
  request: ApplySaveRequest | undefined;
  blocker: SaveBlocker | undefined;
  linkedDatasetName: string;
  conflict: AddedCodeConflict | undefined;
} {
  const { dataset, flow } = props;
  const { state, targets } = flow;
  const defaultName = useDefaultLinkedName(dataset.name, state.picks);
  const linkedDatasetName = state.linkedDatasetName ?? defaultName;
  const request = buildSaveRequest({
    state,
    columns: props.columns,
    unmatched: flow.unmatched,
    codeLists: props.lookups.codeLists,
    isLinkedDataset: targets?.isLinkedDataset ?? false,
    linkedDatasetName,
  });
  const addedCodeConflicts = findAddedCodeConflicts({
    picks: state.picks,
    resolutions: state.resolutions,
    unmatchedByColumnId:
      flow.unmatched.status === "ready" ? flow.unmatched.result : new Map(),
  });
  const blocker = getSaveBlocker({
    request,
    targets,
    hasConfirmedWorkspaceChange: state.hasConfirmedWorkspaceChange,
    unmatched: flow.unmatched,
    addedCodeConflicts,
  });
  return {
    request,
    blocker,
    linkedDatasetName,
    conflict: addedCodeConflicts[0],
  };
}

/** Save as step when at least one column is being converted. */
export function ConvertingSaveStep(props: Readonly<Props>): ReactNode {
  const { dataset, flow } = props;
  const { request, blocker, linkedDatasetName, conflict } =
    useConvertingSave(props);
  const label = useSaveLabel({ datasetName: dataset.name, request });
  const [save, isSaving] = useSaveApply(dataset);
  return (
    <>
      <SaveAsBody
        dataset={dataset}
        columns={props.columns}
        existingBindings={props.existingBindings}
        flow={flow}
        lookups={props.lookups}
        summary={props.summary}
        linkedDatasetName={linkedDatasetName}
        isLinkedTarget={request?.kind === "linked"}
        conflict={conflict}
      />
      {props.preview}
      <SaveFooter
        label={label}
        isDisabled={blocker !== undefined}
        isSaving={isSaving}
        onBack={() => {
          flow.dispatch({ type: "go_to_step", step: "unmatched" });
        }}
        onSave={() => {
          if (request) {
            save(request);
          }
        }}
      />
    </>
  );
}
