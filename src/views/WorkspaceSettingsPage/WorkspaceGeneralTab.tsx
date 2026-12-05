import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaForm } from "@/components/forms/AvaForm/AvaForm";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { WorkspaceDangerZone } from "./WorkspaceDangerZone";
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

/** General settings tab with workspace name editor and owner danger zone. */
export function WorkspaceGeneralTab({
  workspace,
  isWorkspaceOwner,
}: Props): ReactNode {
  const { t } = useLingui();
  const [saveWorkspace, isWorkspaceSaving] = useSaveWorkspaceNameMutation();

  return (
    <Stack gap="xl">
      <AvaForm
        fields={{
          workspaceName: {
            key: "workspaceName",
            type: "text",
            initialValue: workspace.name,
            label: t`Workspace Name`,
            validateFn: (value: string) => {
              return value.trim() === ""
                ? t`Workspace name is required`
                : undefined;
            },
          },
        }}
        formElements={["workspaceName"]}
        disableSubmitWhileUnchanged
        buttonAlignment="right"
        submitIsLoading={isWorkspaceSaving}
        onSubmit={(values) => {
          saveWorkspace({
            id: workspace.id,
            data: { name: values.workspaceName },
          });
        }}
      />
      {isWorkspaceOwner ? <WorkspaceDangerZone workspace={workspace} /> : null}
    </Stack>
  );
}
