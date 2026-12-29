import { propNotEq } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Modal, Stack, Text, TextInput } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { notifyError } from "@/utils/notifications/notify";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Dispatch, ReactNode, SetStateAction } from "react";

type Props = {
  workspace: Workspace.WithSubscription;
  opened: boolean;
  onClose: () => void;
};

type DeleteWorkspaceModalState = {
  deleteConfirmName: string;
  setDeleteConfirmName: Dispatch<SetStateAction<string>>;
  isDeletingWorkspace: boolean;
  canDelete: boolean;
  onCloseModal: () => void;
  onConfirmDelete: () => void;
};

function useDeleteWorkspaceMutation(
  workspaceId: Workspace.Id,
): ReturnType<typeof WorkspaceClient.useDeleteWorkspace> {
  const { t } = useLingui();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return WorkspaceClient.useDeleteWorkspace({
    onSuccess: () => {
      queryClient.setQueryData<Workspace.WithSubscription[]>(
        WorkspaceClient.QueryKeys.getWorkspacesOfCurrentUser(),
        (prevWorkspaces) => {
          return prevWorkspaces?.filter(propNotEq("id", workspaceId)) ?? [];
        },
      );
      void navigate({ to: AppLinks.home.to });
    },
    onError: (error: Error) => {
      notifyError({
        title: t`Failed to delete workspace`,
        message: error.message,
      });
    },
  });
}

function useDeleteWorkspaceModalState({
  workspace,
  onClose,
}: {
  workspace: Workspace.WithSubscription;
  onClose: () => void;
}): DeleteWorkspaceModalState {
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deleteWorkspace, isDeletingWorkspace] = useDeleteWorkspaceMutation(
    workspace.id,
  );
  return {
    deleteConfirmName,
    setDeleteConfirmName,
    isDeletingWorkspace,
    canDelete: deleteConfirmName.trim() === workspace.name,
    onCloseModal: () => {
      setDeleteConfirmName("");
      onClose();
    },
    onConfirmDelete: () => {
      deleteWorkspace({ workspaceId: workspace.id });
    },
  };
}

/** Name-confirmation modal for permanently deleting a workspace. */
export function DeleteWorkspaceModal(props: Props): ReactNode {
  const { t } = useLingui();
  const state = useDeleteWorkspaceModalState({
    workspace: props.workspace,
    onClose: props.onClose,
  });

  return (
    <Modal
      opened={props.opened}
      onClose={state.onCloseModal}
      title={t`Delete workspace`}
    >
      <Stack gap="md">
        <Text size="sm">
          <Trans>
            This will permanently delete <strong>{props.workspace.name}</strong>{" "}
            and all of its data. This action cannot be undone.
          </Trans>
        </Text>
        <TextInput
          label={t`Type the workspace name to confirm`}
          placeholder={props.workspace.name}
          value={state.deleteConfirmName}
          onChange={(e) => {
            state.setDeleteConfirmName(e.currentTarget.value);
          }}
        />
        <Group justify="flex-end">
          <Button variant="default" onClick={state.onCloseModal}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            color="red"
            disabled={!state.canDelete}
            loading={state.isDeletingWorkspace}
            onClick={state.onConfirmDelete}
          >
            <Trans>Delete workspace</Trans>
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
