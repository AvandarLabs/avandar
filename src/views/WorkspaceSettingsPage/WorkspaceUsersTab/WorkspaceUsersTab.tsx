import { useLingui } from "@lingui/react/macro";
import { Box, Card, LoadingOverlay } from "@mantine/core";
import { useState } from "react";
import { SubscriptionModule } from "$/models/Subscription/SubscriptionModule/SubscriptionModule";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { WorkspaceInviteClient } from "@/clients/WorkspaceInviteClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useIsGlobalAdmin } from "@/hooks/permissions/useIsGlobalAdmin/useIsGlobalAdmin";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { WorkspaceUserPermissionsDrawer } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/WorkspaceUserPermissionsDrawer";
import { useWorkspaceInviteModal } from "@/views/WorkspaceSettingsPage/WorkspaceUsersForm/useWorkspaceInviteModal";
import { usePrivateResourceRemovalState } from "./usePrivateResourceRemovalState/usePrivateResourceRemovalState";
import { WorkspaceUsersHeader } from "./WorkspaceUsersHeader";
import { WorkspaceUsersTable } from "./WorkspaceUsersTable";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { Workspace } from "$/models/Workspace/Workspace";

function useRemoveMemberMutation(workspaceId: Workspace.Id) {
  const { t } = useLingui();
  return WorkspaceClient.useRemoveMember({
    onSuccess: () => {
      return notifySuccess({ title: t`User removed` });
    },
    onError: (error: Error) => {
      return notifyError({ title: t`Remove failed`, message: error.message });
    },
    queriesToInvalidate: [
      WorkspaceClient.QueryKeys.getUsersForWorkspace({ workspaceId }),
      WorkspaceInviteClient.QueryKeys.getPendingInvites({ workspaceId }),
    ],
  });
}

function useWorkspaceUsersTabData() {
  const workspace = useCurrentWorkspace();
  const [workspaceUsers = [], workspaceUsersLoading] =
    WorkspaceClient.useGetUsersForWorkspace({
      workspaceId: workspace.id,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  const [pendingInvites = [], pendingInvitesLoading] =
    WorkspaceInviteClient.useGetPendingInvites({ workspaceId: workspace.id });
  const [roleGroups = [], roleGroupsLoading] =
    PermissionsClient.useGetRoleGroupsWithMatrices({
      workspaceId: workspace.id,
    });
  const { isFetchingPrivateCounts, privateResourceTotalByUserId } =
    usePrivateResourceRemovalState(workspace.id);
  const [removeMember, isRemovingMember] = useRemoveMemberMutation(
    workspace.id,
  );
  const loadingSeats = pendingInvitesLoading || workspaceUsersLoading;
  const memberCount = workspaceUsers.length + pendingInvites.length;
  const openInviteModal = useWorkspaceInviteModal({
    numberOfSeats: loadingSeats ? undefined : memberCount,
    roleGroups,
  });
  return {
    workspace,
    workspaceUsers,
    pendingInvites,
    roleGroups,
    privateResourceTotalByUserId,
    removeMember,
    loadingSeats,
    openInviteModal,
    isBusy:
      loadingSeats ||
      isFetchingPrivateCounts ||
      isRemovingMember ||
      roleGroupsLoading,
    seatInfo: SubscriptionModule.getSeatInfo({
      subscription: workspace.subscription,
      numMembersInWorkspace: memberCount,
    }),
  };
}

/**
 * Members and pending invites table with invite and per-member permissions.
 */
export function WorkspaceUsersTab(): JSX.Element | null {
  const isAdmin = useIsGlobalAdmin();
  const [drawerMember, setDrawerMember] =
    useState<WorkspaceMemberProfile | null>(null);
  const data = useWorkspaceUsersTabData();

  return (
    <Box w="100%">
      <WorkspaceUserPermissionsDrawer
        isOpen={drawerMember !== null}
        onClose={() => {
          setDrawerMember(null);
        }}
        member={drawerMember}
        roleGroups={data.roleGroups}
      />
      <LoadingOverlay visible={data.isBusy} zIndex={1000} />
      <Card withBorder p="lg" w="100%" maw="1000px">
        <WorkspaceUsersHeader
          loadingSeats={data.loadingSeats}
          usedSeats={data.seatInfo.usedSeats}
          maxSeats={data.seatInfo.maxSeats}
          remainingSeats={data.seatInfo.remainingSeats}
          isAdmin={isAdmin}
          onInvite={data.openInviteModal}
        />
        <WorkspaceUsersTable
          workspaceUsers={data.workspaceUsers}
          pendingInvites={data.pendingInvites}
          ownerId={data.workspace.ownerId}
          workspaceSlug={data.workspace.slug}
          isAdmin={isAdmin}
          privateResourceTotalByUserId={data.privateResourceTotalByUserId}
          onEditMember={setDrawerMember}
          onConfirmRemoveMember={(userId) => {
            data.removeMember({ workspaceId: data.workspace.id, userId });
          }}
        />
      </Card>
    </Box>
  );
}
