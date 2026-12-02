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
import type { RoleGroupWithMatrix } from "@/clients/permissions/PermissionsClient";
import type { WorkspaceInvite } from "$/models/WorkspaceInvite/WorkspaceInvite";

type WorkspaceUsersTabData = {
  workspace: Workspace.WithSubscription;
  workspaceUsers: WorkspaceMemberProfile[];
  pendingInvites: WorkspaceInvite.T[];
  roleGroups: RoleGroupWithMatrix[];
  isRoleGroupsFetching: boolean;
  privateResourceTotalByUserId: Readonly<Record<string, number>>;
  removeMember: ReturnType<typeof WorkspaceClient.useRemoveMember>[0];
  loadingSeats: boolean;
  openInviteModal: () => void;
  isBusy: boolean;
  seatInfo: ReturnType<typeof SubscriptionModule.getSeatInfo>;
};

function useRemoveMemberMutation(
  workspaceId: Workspace.Id,
): ReturnType<typeof WorkspaceClient.useRemoveMember> {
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

type WorkspaceUsersQueries = {
  workspaceUsers: WorkspaceMemberProfile[];
  pendingInvites: WorkspaceInvite.T[];
  roleGroups: RoleGroupWithMatrix[];
  loadingSeats: boolean;
  isRoleGroupsFetching: boolean;
};

function useWorkspaceUsersQueries(
  workspaceId: Workspace.Id,
): WorkspaceUsersQueries {
  const [workspaceUsers = [], workspaceUsersLoading] =
    WorkspaceClient.useGetUsersForWorkspace({
      workspaceId,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  const [pendingInvites = [], pendingInvitesLoading] =
    WorkspaceInviteClient.useGetPendingInvites({ workspaceId });
  const [roleGroups = [], roleGroupsLoading, roleGroupsQuery] =
    PermissionsClient.useGetRoleGroupsWithMatrices({
      workspaceId,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  return {
    workspaceUsers,
    pendingInvites,
    roleGroups,
    loadingSeats: pendingInvitesLoading || workspaceUsersLoading,
    isRoleGroupsFetching: roleGroupsLoading || roleGroupsQuery.isFetching,
  };
}

function useWorkspaceUsersTabData(): WorkspaceUsersTabData {
  const workspace = useCurrentWorkspace();
  const queries = useWorkspaceUsersQueries(workspace.id);
  const { isFetchingPrivateCounts, privateResourceTotalByUserId } =
    usePrivateResourceRemovalState(workspace.id);
  const [removeMember, isRemovingMember] = useRemoveMemberMutation(
    workspace.id,
  );
  const memberCount =
    queries.workspaceUsers.length + queries.pendingInvites.length;
  const openInviteModal = useWorkspaceInviteModal({
    numberOfSeats: queries.loadingSeats ? undefined : memberCount,
    roleGroups: queries.roleGroups,
    isRoleGroupsFetching: queries.isRoleGroupsFetching,
  });
  return {
    workspace,
    ...queries,
    privateResourceTotalByUserId,
    removeMember,
    openInviteModal,
    isBusy:
      queries.loadingSeats ||
      isFetchingPrivateCounts ||
      isRemovingMember ||
      queries.isRoleGroupsFetching,
    seatInfo: SubscriptionModule.getSeatInfo({
      subscription: workspace.subscription,
      numMembersInWorkspace: memberCount,
    }),
  };
}

type DrawerControl = {
  drawerMember: WorkspaceMemberProfile | undefined;
  onCloseDrawer: () => void;
  onEditMember: (member: WorkspaceMemberProfile) => void;
};

function useMemberPermissionsDrawerControl(isBlocked: boolean): DrawerControl {
  const [drawerMember, setDrawerMember] = useState<
    WorkspaceMemberProfile | undefined
  >(undefined);
  return {
    drawerMember,
    onCloseDrawer: () => {
      setDrawerMember(undefined);
    },
    onEditMember: (member) => {
      if (!isBlocked) {
        setDrawerMember(member);
      }
    },
  };
}

/**
 * Members and pending invites table with invite and per-member permissions.
 */
export function WorkspaceUsersTab(): JSX.Element | null {
  const isAdmin = useIsGlobalAdmin();
  const data = useWorkspaceUsersTabData();
  const drawer = useMemberPermissionsDrawerControl(data.isRoleGroupsFetching);

  return (
    <Box w="100%">
      <WorkspaceUserPermissionsDrawer
        isOpen={drawer.drawerMember !== undefined}
        onClose={drawer.onCloseDrawer}
        member={drawer.drawerMember ?? null}
        roleGroups={data.roleGroups}
        roleGroupsFetching={data.isRoleGroupsFetching}
      />
      <LoadingOverlay visible={data.isBusy} zIndex={1000} />
      <Card withBorder p="lg" w="100%" maw="1000px">
        <WorkspaceUsersHeader
          loadingSeats={data.loadingSeats}
          isInviteDisabled={data.isRoleGroupsFetching}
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
          isEditMemberDisabled={data.isRoleGroupsFetching}
          privateResourceTotalByUserId={data.privateResourceTotalByUserId}
          onEditMember={drawer.onEditMember}
          onConfirmRemoveMember={(userId) => {
            data.removeMember({ workspaceId: data.workspace.id, userId });
          }}
        />
      </Card>
    </Box>
  );
}
