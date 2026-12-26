import { useLingui } from "@lingui/react/macro";
import { Checkbox, TextInput } from "@mantine/core";
import type {
  ApplyDictionariesAction,
  ApplyDictionariesState,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ApplyTargets } from "@/views/DataManagerApp/ApplyDictionariesView/applyTargets/applyTargets";
import type { Dispatch, ReactNode } from "react";

type Props = {
  datasetName: string;
  targets: ApplyTargets;
  state: ApplyDictionariesState;
  linkedDatasetName: string;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

/** Linked name input or workspace confirmation for the chosen save target. */
export function SaveTargetDetailField(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { datasetName, targets, state, dispatch } = props;
  if (state.saveTarget === "linked") {
    return (
      <TextInput
        label={t`Name`}
        value={props.linkedDatasetName}
        onChange={(event) => {
          dispatch({
            type: "set_linked_name",
            name: event.currentTarget.value,
          });
        }}
      />
    );
  }
  if (state.saveTarget === "in_place" && targets.inPlace.storage === "synced") {
    return (
      <Checkbox
        label={t`I understand this changes ${datasetName} for the whole workspace`}
        checked={state.hasConfirmedWorkspaceChange}
        onChange={(event) => {
          dispatch({
            type: "set_workspace_change_confirmed",
            isConfirmed: event.currentTarget.checked,
          });
        }}
      />
    );
  }
  return null;
}
