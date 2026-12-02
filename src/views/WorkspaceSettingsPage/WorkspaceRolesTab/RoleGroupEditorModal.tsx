import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Modal, Stack, TextInput } from "@mantine/core";
import { Permissions } from "$/models/Permissions/Permissions";
import { WorkspaceAppRoleMatrixForm } from "@/views/WorkspaceSettingsPage/WorkspaceAppRoleMatrixForm/WorkspaceAppRoleMatrixForm";
import type {
  RoleEditorAction,
  RoleEditorState,
} from "./useWorkspaceRolesState";
import type {
  BuiltinPresetType,
  UserAppRolesMatrix,
} from "$/models/Permissions/Permissions.types";
import type { ReactNode } from "react";

type Props = {
  editorState: RoleEditorState;
  isSaving: boolean;
  isRoleGroupsFetching: boolean;
  dispatchEditor: React.Dispatch<RoleEditorAction>;
  onSave: () => void;
};

type RoleEditorHandlers = {
  onClose: () => void;
  onNameChange: (nameDraft: string) => void;
  onRolesMatrixChange: (nextRolesMatrix: UserAppRolesMatrix) => void;
  onPresetChange: (nextPresetType: BuiltinPresetType) => void;
};

function _buildEditorHandlers(
  dispatchEditor: React.Dispatch<RoleEditorAction>,
): RoleEditorHandlers {
  return {
    onClose: () => {
      dispatchEditor({ type: "close" });
    },
    onNameChange: (nameDraft: string) => {
      dispatchEditor({ type: "nameChanged", nameDraft });
    },
    onRolesMatrixChange: (nextRolesMatrix: UserAppRolesMatrix) => {
      dispatchEditor({
        type: "matrixChanged",
        matrixDraft: nextRolesMatrix,
        builtinPresetType:
          Permissions.RolesMatrix.roleGroupPresetTypeFromRoleMatrix(
            nextRolesMatrix,
          ),
      });
    },
    onPresetChange: (nextPresetType: BuiltinPresetType) => {
      dispatchEditor({
        type: "builtinPresetTypeChanged",
        builtinPresetType: nextPresetType,
      });
    },
  };
}

/** Modal form for creating or editing a custom role group. */
export function RoleGroupEditorModal(props: Props): ReactNode {
  const { t } = useLingui();
  const { editorState, isSaving, isRoleGroupsFetching, onSave } = props;
  const isDisabled = isSaving || isRoleGroupsFetching;
  const handlers = _buildEditorHandlers(props.dispatchEditor);
  return (
    <Modal
      opened={editorState.editorOpen}
      onClose={handlers.onClose}
      title={
        editorState.editingGroup ? t`Edit role group` : t`New role group`
      }
    >
      <Stack gap="md">
        <TextInput
          label={t`Name`}
          value={editorState.nameDraft}
          disabled={isDisabled}
          onChange={(e) => {
            handlers.onNameChange(e.currentTarget.value);
          }}
        />
        <WorkspaceAppRoleMatrixForm
          rolesMatrix={editorState.matrixDraft}
          onRolesMatrixChange={handlers.onRolesMatrixChange}
          builtinPresetTypes={editorState.builtinPresetType}
          onBuiltinPresetTypeChange={handlers.onPresetChange}
          disabled={isDisabled}
        />
        <Button loading={isSaving} disabled={isDisabled} onClick={onSave}>
          <Trans>Save</Trans>
        </Button>
      </Stack>
    </Modal>
  );
}
