import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { isNotEmpty } from "@mantine/form";
import { useState } from "react";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaForm } from "@/components/forms/AvaForm/AvaForm";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { WorkspaceDangerZone } from "@/views/WorkspaceSettingsPage/WorkspaceDangerZone";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

type Props = {
  workspace: Workspace.WithSubscription;
  isWorkspaceOwner: boolean;
};

function useSaveWorkspaceNameMutation(): ReturnType<
  typeof WorkspaceClient.useUpdate
> {
  const { t } = useLingui();
  return WorkspaceClient.useUpdate({
    queriesToInvalidate: [
      WorkspaceClient.QueryKeys.getWorkspacesOfCurrentUser(),
    ],
    onSuccess: () => {
      notifySuccess({
        title: t`Workspace name updated`,
        message: t`The workspace name was saved successfully.`,
      });
    },
    onError: (error: Error) => {
      notifyError({
        title: t`Failed to update workspace name`,
        message: error.message,
      });
    },
  });
}

/** The form that renames a workspace. */
function WorkspaceNameForm({
  workspace,
}: Readonly<Pick<Props, "workspace">>): ReactNode {
  const { t } = useLingui();
  const [saveWorkspace, isWorkspaceSaving] = useSaveWorkspaceNameMutation();
  // The form keeps the name it began with when the workspace refreshes, so a
  // rename is an edit of that workspace, or of the one the last save returned.
  const [seenWorkspace, setSeenWorkspace] = useState<Workspace.T>(workspace);

  return (
    <AvaForm
      fields={{
        workspaceName: {
          key: "workspaceName",
          type: "text",
          initialValue: workspace.name,
          label: t`Workspace Name`,
          validateFn: isNotEmpty(t`Workspace name is required`),
        },
      }}
      formElements={["workspaceName"]}
      disableSubmitWhileUnchanged
      buttonAlignment="right"
      submitIsLoading={isWorkspaceSaving}
      onSubmit={(values) => {
        saveWorkspace(
          { from: seenWorkspace, data: { name: values.workspaceName } },
          {
            onSuccess: (savedWorkspace) => {
              setSeenWorkspace(savedWorkspace);
            },
          },
        );
      }}
    />
  );
}

/** General settings tab with workspace name editor and owner danger zone. */
export function WorkspaceGeneralTab({
  workspace,
  isWorkspaceOwner,
}: Props): ReactNode {
  return (
    <Stack gap="xl">
      <WorkspaceNameForm key={workspace.id} workspace={workspace} />
      {isWorkspaceOwner ? <WorkspaceDangerZone workspace={workspace} /> : null}
    </Stack>
  );
}
