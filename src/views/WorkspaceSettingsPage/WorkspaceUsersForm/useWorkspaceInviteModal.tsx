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
import type {
  RoleGroupWithMatrix,
  UserGroupRow,
} from "@/clients/permissions/PermissionsClient";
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
  roleGroupsRef: RefObject<readonly RoleGroupWithMatrix[]>,
): UseMutationResultTuple<unknown, SendInviteVariables>[0] {
  const [sendInvite] = useMutation({
    mutationFn: (variables: SendInviteVariables) => {
      const payload = buildWorkspaceInviteRolePayload(
        variables.rolesMatrix,
        roleGroupsRef.current,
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

type SubmitWorkspaceInviteOptions = {
  fieldsRef: RefObject<WorkspaceInviteModalFieldsRef | null>;
  isRoleGroupsFetchingRef: RefObject<boolean>;
  modalId: string;
  workspaceId: Workspace.Id;
  sendInviteAsync: (variables: SendInviteVariables) => Promise<unknown>;
  successTitle: string;
};

async function _submitWorkspaceInvite({
  fieldsRef,
  isRoleGroupsFetchingRef,
  modalId,
  workspaceId,
  sendInviteAsync,
  successTitle,
}: SubmitWorkspaceInviteOptions): Promise<void> {
  if (isRoleGroupsFetchingRef.current || !fieldsRef.current?.validate()) {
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

type OpenInviteConfirmParams = {
  fieldsRef: RefObject<WorkspaceInviteModalFieldsRef | null>;
  isRoleGroupsFetchingRef: RefObject<boolean>;
  workspaceId: Workspace.Id;
  featurePlanType: string | undefined;
  userGroups: readonly UserGroupRow[];
  userGroupsLoading: boolean;
  sendInviteAsync: (variables: SendInviteVariables) => Promise<unknown>;
  labels: {
    title: string;
    confirm: string;
    cancel: string;
    successTitle: string;
  };
};

function _openWorkspaceInviteConfirmModal(
  params: OpenInviteConfirmParams,
): void {
  const { fieldsRef, labels } = params;
  let modalId = "";
  const submit = (): void => {
    void _submitWorkspaceInvite({
      fieldsRef,
      isRoleGroupsFetchingRef: params.isRoleGroupsFetchingRef,
      modalId,
      workspaceId: params.workspaceId,
      sendInviteAsync: params.sendInviteAsync,
      successTitle: labels.successTitle,
    });
  };
  modalId = modals.openConfirmModal({
    title: labels.title,
    transitionProps: {
      onEntered: () => {
        fieldsRef.current?.notifyModalOpened();
      },
    },
    labels: { confirm: labels.confirm, cancel: labels.cancel },
    closeOnConfirm: false,
    onConfirm: submit,
    children: (
      <WorkspaceInviteModalFields
        ref={fieldsRef}
        featurePlanType={params.featurePlanType}
        userGroups={params.userGroups}
        userGroupsLoading={params.userGroupsLoading}
        onPressEnter={submit}
      />
    ),
  });
}

type OpenInviteFormParams = {
  workspaceId: Workspace.Id;
  featurePlanType: string | undefined;
  roleGroups: readonly RoleGroupWithMatrix[];
  isRoleGroupsFetching: boolean;
};

function useOpenInviteFormModal(params: OpenInviteFormParams): () => void {
  const { workspaceId, featurePlanType, roleGroups, isRoleGroupsFetching } =
    params;
  const { t } = useLingui();
  const fieldsRef = useRef<WorkspaceInviteModalFieldsRef>(null);
  const roleGroupsRef = useRef(roleGroups);
  roleGroupsRef.current = roleGroups;
  const isRoleGroupsFetchingRef = useRef(isRoleGroupsFetching);
  isRoleGroupsFetchingRef.current = isRoleGroupsFetching;
  const [userGroups = [], userGroupsLoading] =
    PermissionsClient.useGetUserGroups({
      workspaceId,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  const sendInvite = useSendWorkspaceInviteMutation(workspaceId, roleGroupsRef);

  return (): void => {
    _openWorkspaceInviteConfirmModal({
      fieldsRef,
      isRoleGroupsFetchingRef,
      workspaceId,
      featurePlanType,
      userGroups,
      userGroupsLoading,
      sendInviteAsync: sendInvite.async,
      labels: {
        title: t`Invite a member`,
        confirm: t`Send invite`,
        cancel: t`Cancel`,
        successTitle: t`Invite sent`,
      },
    });
  };
}

type WorkspaceInviteModalParams = {
  numberOfSeats: number | undefined;
  roleGroups: readonly RoleGroupWithMatrix[];
  isRoleGroupsFetching?: boolean;
};

/** Opens the workspace invite modal, or a seat-limit modal when at capacity. */
export function useWorkspaceInviteModal(
  params: WorkspaceInviteModalParams,
): () => void {
  const { numberOfSeats, roleGroups, isRoleGroupsFetching = false } = params;
  const featurePlanType = useFeaturePlanType();
  const workspace = useCurrentWorkspace();
  const user = useCurrentUser();
  const openSeatLimitModal = useOpenSeatLimitModal();
  const openInviteModal = useOpenInviteFormModal({
    workspaceId: workspace.id,
    featurePlanType,
    roleGroups,
    isRoleGroupsFetching,
  });

  return (): void => {
    if (
      numberOfSeats === undefined ||
      isRoleGroupsFetching ||
      workspace.subscription === undefined
    ) {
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
