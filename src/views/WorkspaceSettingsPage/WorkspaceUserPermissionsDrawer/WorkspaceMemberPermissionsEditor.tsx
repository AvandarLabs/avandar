import { Trans, useLingui } from "@lingui/react/macro";
import { Button, MultiSelect, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { Permissions } from "$/models/Permissions/Permissions";
import { MemberAccessConflictError } from "@/clients/permissions/MemberAccessConflictError";
import { MemberAccessPermissionError } from "@/clients/permissions/MemberAccessPermissionError";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { WorkspaceMembershipNotFoundError } from "@/clients/permissions/WorkspaceMembershipNotFoundError";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { Logger } from "@/utils/Logger";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { WorkspaceAppRoleMatrixForm } from "@/views/WorkspaceSettingsPage/WorkspaceAppRoleMatrixForm/WorkspaceAppRoleMatrixForm";
import type {
  BuiltinPresetType,
  UserAppRolesMatrix,
} from "$/models/Permissions/Permissions.types";
import type { User } from "$/models/User/User";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types";
import type { UserGroupRow } from "@/clients/permissions/PermissionsClient";
import type { Dispatch, SetStateAction } from "react";

type Props = {
  member: WorkspaceMemberProfile;
  initialMatrix: UserAppRolesMatrix;
  initialTagIds: readonly string[];
  userGroups: readonly UserGroupRow[];

  /** True while the user-group list is loading *or* refetching. */
  userGroupsFetching: boolean;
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

function useSaveMemberPermissionsMutation({
  workspaceId,
  member,
  onClose,
}: Props): ReturnType<typeof PermissionsClient.useSaveMemberWorkspaceRoles> {
  const { t } = useLingui();
  const { userId, displayName } = member;
  return PermissionsClient.useSaveMemberWorkspaceRoles({
    onSuccess: () => {
      notifySuccess({ title: t`Permissions saved` });
      onClose();
    },
    onError: (error: Error) => {
      Logger.error(error, { devMsg: "Saving member permissions failed" });
      if (error instanceof WorkspaceMembershipNotFoundError) {
        notifyError({
          title: t`Permissions not saved`,
          message: t`${displayName} is no longer a member of this workspace. To give them access, invite them again.`,
        });
        return;
      }
      if (error instanceof MemberAccessPermissionError) {
        notifyError({
          title: t`Permissions not saved`,
          message: t`You do not have permission to change access for ${displayName}. Ask a workspace settings administrator to make this change.`,
        });
        return;
      }
      if (error instanceof MemberAccessConflictError) {
        notifyError({
          title: t`We could not confirm that the permissions were saved`,
          message: t`Someone may have changed access for ${displayName} or deleted a group at the same time. Close this panel, then open it again to see what was saved.`,
        });
        return;
      }
      notifyError({
        title: t`We could not confirm that the permissions were saved`,
        message: t`Some changes may be missing. Check your internet connection, then select Save changes again.`,
      });
    },
    queriesToInvalidate: [
      WorkspaceClient.QueryKeys.getUsersForWorkspace({ workspaceId }),
      PermissionsClient.QueryKeys.getRoleGroupsWithMatrices({ workspaceId }),
      PermissionsClient.QueryKeys.getMemberAppRoles({ workspaceId, userId }),
      PermissionsClient.QueryKeys.getMemberUserGroupIds({
        workspaceId,
        userId,
      }),
    ],
  });
}

type SubmitMemberPermissionsOptions = {
  props: Props;
  savedByUserId: User.Id | undefined;
  isSaving: boolean;
  rolesMatrix: UserAppRolesMatrix;
  tagIds: string[];
  saveMember: ReturnType<typeof useSaveMemberPermissionsMutation>[0];
};

function _submitMemberPermissions(
  params: SubmitMemberPermissionsOptions,
): void {
  if (params.isSaving) {
    return;
  }
  params.saveMember({
    workspaceId: params.props.workspaceId,
    userId: params.props.member.userId,
    savedByUserId: params.savedByUserId,
    targetMatrix: params.rolesMatrix,
    userGroupIds: params.tagIds,
  });
}

function useMemberPermissionsEditorState(props: Props): EditorState {
  const { initialMatrix, initialTagIds } = props;
  const currentUser = useCurrentUser();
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
  const [saveMember, isSaving] = useSaveMemberPermissionsMutation(props);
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
      _submitMemberPermissions({
        props,
        savedByUserId: currentUser?.id,
        isSaving,
        rolesMatrix,
        tagIds,
        saveMember,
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
      <Button
        loading={state.isSaving}
        disabled={state.isSaving}
        onClick={state.onSave}
      >
        <Trans>Save changes</Trans>
      </Button>
    </Stack>
  );
}
