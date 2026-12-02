import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { modals } from "@mantine/modals";
import { useRef } from "react";
import { buildWorkspaceInviteRolePayload } from "$/models/Permissions/inviteRolePayload";
import { Subscription } from "$/models/Subscription/Subscription";
import { APIClient } from "@/clients/APIClient";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { WorkspaceInviteClient } from "@/clients/WorkspaceInviteClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useFeaturePlanType } from "@/hooks/workspaces/useCurrentSubscriptionType";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifySuccess } from "@/utils/notifications/notify";
import { WorkspaceInviteModalFields } from "@/views/WorkspaceSettingsPage/WorkspaceUsersForm/WorkspaceInviteModalFields";
import { useOpenSeatLimitModal } from "./useOpenSeatLimitModal";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { RoleGroupWithMatrix } from "@/clients/permissions/PermissionsClient";
import type { WorkspaceInviteModalFieldsRef } from "@/views/WorkspaceSettingsPage/WorkspaceUsersForm/WorkspaceInviteModalFields";
import type { UseMutationResultTuple } from "@avandar/query-hooks";
import type { RefObject } from "react";

type SendInviteVariables = {
  workspaceId: Workspace.Id;
  email: string;
  rolesMatrix: UserAppRolesMatrix;
  userGroupIds: readonly string[];
};

function useSendWorkspaceInviteMutation(
  workspaceId: Workspace.Id,
  roleGroups: readonly RoleGroupWithMatrix[],
): UseMutationResultTuple<unknown, SendInviteVariables>[0] {
  const [sendInvite] = useMutation({
    mutationFn: (variables: SendInviteVariables) => {
      const payload = buildWorkspaceInviteRolePayload(
        variables.rolesMatrix,
        roleGroups,
      );
      return APIClient.post({
        route: "workspaces/:workspaceId/invite",
        pathParams: { workspaceId: variables.workspaceId },
        body: {
          emailToInvite: variables.email,
          roleGroupId: payload.roleGroupId,
          roleOverrides: payload.roleOverrides,
          userGroupIds: [...variables.userGroupIds],
        },
      });
    },
    queriesToInvalidate: [
      WorkspaceInviteClient.QueryKeys.getPendingInvites({ workspaceId }),
    ],
  });
  return sendInvite;
}

async function _submitWorkspaceInvite({
  fieldsRef,
  modalId,
  workspaceId,
  sendInviteAsync,
  successTitle,
}: {
  fieldsRef: RefObject<WorkspaceInviteModalFieldsRef | null>;
  modalId: string;
  workspaceId: Workspace.Id;
  sendInviteAsync: (variables: SendInviteVariables) => Promise<unknown>;
  successTitle: string;
}): Promise<void> {
  if (!fieldsRef.current?.validate()) {
    return;
  }
  const { email, rolesMatrix, tagIds } = fieldsRef.current.getState();
  if (!email) {
    return;
  }
  modals.updateModal({ modalId, confirmProps: { loading: true } });
  try {
    await sendInviteAsync({
      workspaceId,
      email,
      rolesMatrix,
      userGroupIds: tagIds,
    });
    notifySuccess({ title: successTitle });
    modals.close(modalId);
  } catch {
    modals.updateModal({ modalId, confirmProps: { loading: false } });
  }
}

type OpenInviteFormParams = {
  workspaceId: Workspace.Id;
  featurePlanType: string | undefined;
  roleGroups: readonly RoleGroupWithMatrix[];
};

function useOpenInviteFormModal(params: OpenInviteFormParams): () => void {
  const { workspaceId, featurePlanType, roleGroups } = params;
  const { t } = useLingui();
  const fieldsRef = useRef<WorkspaceInviteModalFieldsRef>(null);
  const [userGroups = [], userGroupsLoading] =
    PermissionsClient.useGetUserGroups({
      workspaceId,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  const sendInvite = useSendWorkspaceInviteMutation(workspaceId, roleGroups);

  return (): void => {
    let modalId = "";
    const submit = (): void => {
      void _submitWorkspaceInvite({
        fieldsRef,
        modalId,
        workspaceId,
        sendInviteAsync: sendInvite.async,
        successTitle: t`Invite sent`,
      });
    };
    modalId = modals.openConfirmModal({
      title: t`Invite a member`,
      transitionProps: {
        onEntered: () => {
          fieldsRef.current?.notifyModalOpened();
        },
      },
      labels: { confirm: t`Send invite`, cancel: t`Cancel` },
      closeOnConfirm: false,
      onConfirm: submit,
      children: (
        <WorkspaceInviteModalFields
          ref={fieldsRef}
          featurePlanType={featurePlanType}
          userGroups={userGroups}
          userGroupsLoading={userGroupsLoading}
          onPressEnter={submit}
        />
      ),
    });
  };
}

/** Opens the workspace invite modal, or a seat-limit modal when at capacity. */
export function useWorkspaceInviteModal({
  numberOfSeats,
  roleGroups,
}: {
  numberOfSeats: number | undefined;
  roleGroups: readonly RoleGroupWithMatrix[];
}): () => void {
  const featurePlanType = useFeaturePlanType();
  const workspace = useCurrentWorkspace();
  const user = useCurrentUser();
  const openSeatLimitModal = useOpenSeatLimitModal();
  const openInviteModal = useOpenInviteFormModal({
    workspaceId: workspace.id,
    featurePlanType,
    roleGroups,
  });

  return (): void => {
    if (numberOfSeats === undefined || workspace.subscription === undefined) {
      return;
    }
    const canInvite = Subscription.canInviteMembers({
      subscription: workspace.subscription,
      numMembersInWorkspace: numberOfSeats,
    });
    if (!canInvite) {
      openSeatLimitModal({
        featurePlanType,
        subscription: workspace.subscription,
        numberOfSeats,
        userId: user!.id,
        onSeatsAdded: () => {
          setTimeout(() => {
            openInviteModal();
          }, 300);
        },
      });
      return;
    }
    openInviteModal();
  };
}
