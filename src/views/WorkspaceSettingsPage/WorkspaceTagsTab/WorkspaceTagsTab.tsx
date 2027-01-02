import { Trans, useLingui } from "@lingui/react/macro";
import {
  Button,
  Card,
  Group,
  LoadingOverlay,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useState } from "react";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { WorkspaceUserGroupEditorModal } from "./WorkspaceUserGroupEditorModal";
import { WorkspaceUserGroupRow } from "./WorkspaceUserGroupRow/WorkspaceUserGroupRow";
import type { UserGroupRow } from "@/clients/permissions/PermissionsClient";
import type { ComponentProps, Dispatch, SetStateAction } from "react";

type UserGroupMutations = {
  saveGroup: ReturnType<typeof PermissionsClient.useSaveUserGroup>[0];
  isSaving: boolean;
  deleteGroup: ReturnType<typeof PermissionsClient.useDeleteUserGroup>[0];
};

type UserGroupDraftState = {
  editorOpen: boolean;
  editing: UserGroupRow | undefined;
  nameDraft: string;
  colorDraft: string;
  setNameDraft: Dispatch<SetStateAction<string>>;
  setColorDraft: Dispatch<SetStateAction<string>>;
  openEditor: (row: UserGroupRow | undefined) => void;
  closeEditor: () => void;
};

type EditorModalProps = ComponentProps<typeof WorkspaceUserGroupEditorModal>;

type WorkspaceUserGroupsState = {
  groups: UserGroupRow[];
  groupsLoading: boolean;
  openCreate: () => void;
  openEdit: (row: UserGroupRow) => void;
  onDelete: (userGroupId: UserGroupRow["id"]) => void;
  modalProps: EditorModalProps;
};

function useUserGroupMutations({
  workspaceId,
  onSaved,
}: {
  workspaceId: ReturnType<typeof useCurrentWorkspace>["id"];
  onSaved: () => void;
}): UserGroupMutations {
  const { t } = useLingui();
  const invalidate = [
    PermissionsClient.QueryKeys.getUserGroups({ workspaceId }),
  ];
  const [saveGroup, isSaving] = PermissionsClient.useSaveUserGroup({
    onSuccess: () => {
      notifySuccess({ title: t`User group saved` });
      onSaved();
    },
    onError: (error: Error) => {
      notifyError({ title: t`Save failed`, message: error.message });
    },
    queriesToInvalidate: invalidate,
  });
  const [deleteGroup] = PermissionsClient.useDeleteUserGroup({
    onSuccess: () => {
      notifySuccess({ title: t`User group deleted` });
    },
    onError: (error: Error) => {
      notifyError({ title: t`Delete failed`, message: error.message });
    },
    queriesToInvalidate: invalidate,
  });
  return { saveGroup, isSaving, deleteGroup };
}

function useUserGroupDraftState(): UserGroupDraftState {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<UserGroupRow | undefined>(undefined);
  const [nameDraft, setNameDraft] = useState("");
  const [colorDraft, setColorDraft] = useState("#228be6");
  const openEditor = (row: UserGroupRow | undefined): void => {
    setEditing(row);
    setNameDraft(row?.name ?? "");
    setColorDraft(row?.color ?? "#228be6");
    setEditorOpen(true);
  };
  const closeEditor = (): void => {
    setEditorOpen(false);
  };
  return {
    editorOpen,
    editing,
    nameDraft,
    colorDraft,
    setNameDraft,
    setColorDraft,
    openEditor,
    closeEditor,
  };
}

function _buildEditorModalProps({
  draft,
  isSaving,
  onSave,
}: {
  draft: UserGroupDraftState;
  isSaving: boolean;
  onSave: () => void;
}): EditorModalProps {
  return {
    opened: draft.editorOpen,
    isEditing: Boolean(draft.editing),
    nameDraft: draft.nameDraft,
    colorDraft: draft.colorDraft,
    isSaving,
    onClose: draft.closeEditor,
    onNameChange: draft.setNameDraft,
    onColorChange: draft.setColorDraft,
    onSave,
  };
}

function useWorkspaceUserGroupsState(): WorkspaceUserGroupsState {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const draft = useUserGroupDraftState();
  const [groups = [], groupsLoading] = PermissionsClient.useGetUserGroups({
    workspaceId: workspace.id,
    useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
  });
  const { saveGroup, isSaving, deleteGroup } = useUserGroupMutations({
    workspaceId: workspace.id,
    onSaved: draft.closeEditor,
  });
  const onSave = (): void => {
    if (!draft.nameDraft.trim()) {
      notifyError({ title: t`Name required` });
      return;
    }
    saveGroup({
      workspaceId: workspace.id,
      userGroupId: draft.editing?.id,
      name: draft.nameDraft.trim(),
      color: draft.colorDraft,
    });
  };
  return {
    groups,
    groupsLoading,
    openCreate: () => {
      draft.openEditor(undefined);
    },
    openEdit: draft.openEditor,
    onDelete: (userGroupId: UserGroupRow["id"]) => {
      deleteGroup({ workspaceId: workspace.id, userGroupId });
    },
    modalProps: _buildEditorModalProps({ draft, isSaving, onSave }),
  };
}

/**
 * Renders controls for managing the current workspace's user-group names and
 * colors.
 * WorkspaceSettingsPage uses it to display user-group management in settings.
 */
export function WorkspaceTagsTab(): JSX.Element {
  const state = useWorkspaceUserGroupsState();

  return (
    <Card withBorder p="lg" w="100%" maw="1000px">
      <LoadingOverlay visible={state.groupsLoading} />
      <Stack gap="md">
        <Group justify="space-between">
          <Title order={4}>
            <Trans>User groups</Trans>
          </Title>
          <Button size="xs" onClick={state.openCreate}>
            <Trans>New user group</Trans>
          </Button>
        </Group>
        <Text size="sm" c="dimmed">
          <Trans>
            Create groups for your workspace members. Datasets and dashboards
            can be configured to only share with (or restrict) certain user
            groups.
          </Trans>
        </Text>
        {state.groups.map((userGroupRow) => {
          return (
            <WorkspaceUserGroupRow
              key={userGroupRow.id}
              userGroupRow={userGroupRow}
              onEdit={state.openEdit}
              onDelete={state.onDelete}
            />
          );
        })}
      </Stack>
      <WorkspaceUserGroupEditorModal {...state.modalProps} />
    </Card>
  );
}
