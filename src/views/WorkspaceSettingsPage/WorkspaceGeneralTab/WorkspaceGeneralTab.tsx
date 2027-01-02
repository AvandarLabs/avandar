import { Stack } from "@mantine/core";
import { WorkspaceDangerZone } from "@/views/WorkspaceSettingsPage/WorkspaceDangerZone";
import { WorkspaceNameForm } from "@/views/WorkspaceSettingsPage/WorkspaceGeneralTab/WorkspaceNameForm";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

type Props = {
  workspace: Workspace.WithSubscription;
  isWorkspaceOwner: boolean;
};

/** General settings tab with workspace name editor and owner danger zone. */
export function WorkspaceGeneralTab({
  workspace,
  isWorkspaceOwner,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="xl">
      <WorkspaceNameForm key={workspace.id} workspace={workspace} />
      {isWorkspaceOwner ? <WorkspaceDangerZone workspace={workspace} /> : null}
    </Stack>
  );
}
