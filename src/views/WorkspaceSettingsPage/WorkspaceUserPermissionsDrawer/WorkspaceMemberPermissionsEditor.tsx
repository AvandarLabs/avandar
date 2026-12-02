import { Trans, useLingui } from "@lingui/react/macro";
import { Button, MultiSelect, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { Permissions } from "$/models/Permissions/Permissions";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { WorkspaceAppRoleMatrixForm } from "@/views/WorkspaceSettingsPage/WorkspaceAppRoleMatrixForm/WorkspaceAppRoleMatrixForm";
import type {
  BuiltinPresetType,
  UserAppRolesMatrix,
} from "$/models/Permissions/Permissions.types";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types";
import type {
  RoleGroupWithMatrix,
  UserGroupRow,
} from "@/clients/permissions/PermissionsClient";
import type { Dispatch, SetStateAction } from "react";

type Props = {
  member: WorkspaceMemberProfile;
  initialMatrix: UserAppRolesMatrix;
  initialTagIds: readonly string[];
  userGroups: readonly UserGroupRow[];

  /** True while the user-group list is loading *or* refetching. */
  userGroupsFetching: boolean;
  roleGroups: readonly RoleGroupWithMatrix[];
  workspaceId: WorkspaceId;
  onClose: () => void;
};

type EditorState = {
  rolesMatrix: UserAppRolesMatrix;
  builtinPresetType: BuiltinPresetType;
  tagIds: string[];
  isSaving: boolean;
  setTagIds: Dispatch<SetStateAction<string[]>>;
  setBuiltinPresetType: Dispatch<SetStateAction<BuiltinPresetType>>;
  onRolesMatrixChange: (nextRolesMatrix: UserAppRolesMatrix) => void;
  onSave: () => void;
};

function useSaveMemberPermissionsMutation(
  workspaceId: WorkspaceId,
  onClose: () => void,
): ReturnType<typeof PermissionsClient.useSaveMemberWorkspaceRoles> {
  const { t } = useLingui();
  return PermissionsClient.useSaveMemberWorkspaceRoles({
    onSuccess: () => {
      notifySuccess({ title: t`Permissions saved` });
      onClose();
    },
    onError: (error: Error) => {
      notifyError({ title: t`Save failed`, message: error.message });
    },
    queriesToInvalidate: [
      WorkspaceClient.QueryKeys.getUsersForWorkspace({ workspaceId }),
      PermissionsClient.QueryKeys.getRoleGroupsWithMatrices({ workspaceId }),
    ],
  });
}

function useMemberPermissionsEditorState(props: Props): EditorState {
  const { member, initialMatrix, initialTagIds, roleGroups, workspaceId } =
    props;
  const [rolesMatrix, setRolesMatrix] =
    useState<UserAppRolesMatrix>(initialMatrix);
  const [builtinPresetType, setBuiltinPresetType] = useState<BuiltinPresetType>(
    () => {
      return Permissions.RolesMatrix.roleGroupPresetTypeFromRoleMatrix(
        initialMatrix,
      );
    },
  );
  const [tagIds, setTagIds] = useState<string[]>([...initialTagIds]);
  const [saveMember, isSaving] = useSaveMemberPermissionsMutation(
    workspaceId,
    props.onClose,
  );
  return {
    rolesMatrix,
    builtinPresetType,
    tagIds,
    isSaving,
    setTagIds,
    setBuiltinPresetType,
    onRolesMatrixChange: (nextRolesMatrix: UserAppRolesMatrix) => {
      setRolesMatrix(nextRolesMatrix);
      setBuiltinPresetType(
        Permissions.RolesMatrix.roleGroupPresetTypeFromRoleMatrix(
          nextRolesMatrix,
        ),
      );
    },
    onSave: () => {
      saveMember({
        workspaceId,
        membershipId: member.membershipId,
        userId: member.userId,
        targetMatrix: rolesMatrix,
        userGroupIds: tagIds,
        knownRoleGroups: [...roleGroups],
      });
    },
  };
}

/**
 * Editable member permissions form; mount with `key={member.userId}` so state
 * resets when the selected member changes.
 */
export function WorkspaceMemberPermissionsEditor(props: Props): JSX.Element {
  const { t } = useLingui();
  const state = useMemberPermissionsEditorState(props);

  return (
    <Stack gap="lg">
      <Text size="sm" c="dimmed">
        <Trans>
          Choose a workspace preset or customize per app. User groups control
          dataset and dashboard access intersections.
        </Trans>
      </Text>
      <WorkspaceAppRoleMatrixForm
        rolesMatrix={state.rolesMatrix}
        onRolesMatrixChange={state.onRolesMatrixChange}
        builtinPresetTypes={state.builtinPresetType}
        onBuiltinPresetTypeChange={state.setBuiltinPresetType}
        disabled={state.isSaving}
      />
      <MultiSelect
        label={t`User groups`}
        placeholder={t`Pick user groups for this member`}
        data={props.userGroups.map((group: UserGroupRow) => {
          return { value: group.id, label: group.name };
        })}
        value={state.tagIds}
        onChange={state.setTagIds}
        disabled={props.userGroupsFetching || state.isSaving}
      />
      <Button loading={state.isSaving} onClick={state.onSave}>
        <Trans>Save changes</Trans>
      </Button>
    </Stack>
  );
}
