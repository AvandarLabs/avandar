import { matchLiteral, propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { appLabel } from "$/copy/appLabel";
import { ResourceShareClient } from "@/clients/permissions/ResourceShareClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { notifyError } from "@/utils/notifications/notify";
import { makePrivateConfirmCopy } from "./copy/makePrivateConfirmCopy/makePrivateConfirmCopy";
import { GeneralAccessModule } from "./GeneralAccessModule/GeneralAccessModule";
import { getAppTypeFromResourceType } from "./getAppTypeFromResourceType/getAppTypeFromResourceType";
import type { RoleLevel } from "$/models/Permissions/Permissions";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { MakePrivateConfirmCopy } from "./copy/makePrivateConfirmCopy/makePrivateConfirmCopy";
import type { GeneralAccessValue } from "./GeneralAccessModule/GeneralAccessModule";
import type {
  ResourceShareRow,
  ResourceSharingState,
  ResourceType,
} from "@/clients/permissions/ResourceShareClient";

type UseGeneralAccessControlOptions = {
  resourceName: string;
  resourceType: ResourceType;
  resourceId: string;
  workspaceId: Workspace.Id;
  sharingState: ResourceSharingState | undefined;
  workspaceShare: ResourceShareRow | undefined;
  queryKey: ReturnType<
    typeof ResourceShareClient.QueryKeys.getResourceSharingState
  >;
  isSharingStateFetching: boolean;
  upsertShare: (
    options: Parameters<typeof ResourceShareClient.upsertResourceShare>[0],
  ) => void;
  deleteShare: (
    options: Parameters<typeof ResourceShareClient.deleteResourceShare>[0],
  ) => void;
  setRestricted: (
    options: Parameters<typeof ResourceShareClient.setResourceRestricted>[0],
  ) => void;
  /**
   * Whether "Anyone with the link" is the PENDING selection. Display only, so
   * the pick does not snap back while a publish is in flight. `false` for
   * resource types with no published form.
   */
  isPublicPublishTargeted: boolean;
  /**
   * Whether the resource is publicly published RIGHT NOW. Only this may drive
   * a warning about real exposure, such as the "Make private" confirmation.
   *
   * Separate from `isPublicPublishTargeted` because the two disagree in both
   * directions: a draft merely selected as public would raise a false alarm,
   * and a live public dashboard since selected "Restricted" would suppress the
   * alarm that matters.
   */
  isPubliclyPublished: boolean;
  /**
   * Called with each access choice the user has settled on, so the publish
   * target can follow it. "Only me" counts only once any confirmation it needs
   * is accepted. `undefined` for resource types with no published form.
   */
  onAccessChosen: ((value: GeneralAccessValue) => void) | undefined;
};

/** What the "Only me" confirmation shows and does. */
type MakePrivateConfirmation = {
  isOpen: boolean;
  copy: MakePrivateConfirmCopy;
  onConfirm: () => void;
  onCancel: () => void;
};

type GeneralAccessControl = {
  displayedValue: GeneralAccessValue;
  isOwner: boolean;
  isBusy: boolean;
  onChange: (value: GeneralAccessValue) => void;
  onWorkspaceRoleChange: (role: RoleLevel) => void;
  makePrivateConfirmation: MakePrivateConfirmation;
};

type GeneralAccessActions = UseGeneralAccessControlOptions & {
  derivedValue: GeneralAccessValue;
  displayedValue: GeneralAccessValue;
  isOwner: boolean;
  makePrivate: (
    options: Parameters<typeof ResourceShareClient.makeResourcePrivate>[0],
  ) => void;
  setWantsRestricted: (value: boolean) => void;
  isConfirmingPrivate: boolean;
  setIsConfirmingPrivate: (value: boolean) => void;
};

/** Who loses access when the resource becomes private. */
type PrivateAccessLoss = {
  numUsers: number;
  numGroups: number;
  losesWorkspaceAccess: boolean;
};

function _getPrivateAccessLoss(
  options: Readonly<GeneralAccessActions>,
): PrivateAccessLoss {
  const { sharingState } = options;
  if (!sharingState) {
    return { numUsers: 0, numGroups: 0, losesWorkspaceAccess: false };
  }
  const nonOwnerShares = sharingState.shares.filter((share) => {
    return !(
      share.principalType === "user" &&
      share.principalId === sharingState.ownerId
    );
  });
  return {
    numUsers: nonOwnerShares.filter(propEq("principalType", "user")).length,
    numGroups: nonOwnerShares.filter(propEq("principalType", "user_group"))
      .length,
    losesWorkspaceAccess:
      !sharingState.isRestricted || options.workspaceShare !== undefined,
  };
}

function _doesMakingPrivateNeedConfirmation(
  options: Readonly<GeneralAccessActions>,
): boolean {
  if (!options.isOwner || options.derivedValue === "private") {
    return false;
  }
  const { numUsers, numGroups, losesWorkspaceAccess } =
    _getPrivateAccessLoss(options);
  return numUsers + numGroups > 0 || losesWorkspaceAccess;
}

function _applyPrivateAccess(options: Readonly<GeneralAccessActions>): void {
  const { sharingState } = options;
  if (!sharingState || !options.isOwner) {
    return;
  }
  if (options.derivedValue === "private") {
    options.setWantsRestricted(false);
    return;
  }
  options.makePrivate({
    resourceType: options.resourceType,
    resourceId: options.resourceId,
  });
}

function _applyRestrictedAccess(options: Readonly<GeneralAccessActions>): void {
  const { sharingState } = options;
  if (!sharingState) {
    return;
  }
  options.setWantsRestricted(true);
  if (sharingState.isRestricted) {
    return;
  }
  options.setRestricted({
    workspaceId: options.workspaceId,
    resourceType: options.resourceType,
    resourceId: options.resourceId,
    isRestricted: true,
  });
  if (options.workspaceShare) {
    options.deleteShare({ shareId: options.workspaceShare.id });
  }
}

function _applyWorkspaceAccess(options: Readonly<GeneralAccessActions>): void {
  const { sharingState } = options;
  if (!sharingState) {
    return;
  }
  options.setWantsRestricted(false);
  if (sharingState.isRestricted) {
    options.setRestricted({
      workspaceId: options.workspaceId,
      resourceType: options.resourceType,
      resourceId: options.resourceId,
      isRestricted: false,
    });
  }
  options.upsertShare({
    workspaceId: options.workspaceId,
    resourceType: options.resourceType,
    resourceId: options.resourceId,
    principalType: "workspace",
    principalId: null,
    role: options.workspaceShare?.role ?? "viewer",
  });
}

function _applyGeneralAccessChange(
  options: Readonly<{
    actions: Readonly<GeneralAccessActions>;
    value: GeneralAccessValue;
  }>,
): void {
  options.actions.onAccessChosen?.(options.value);
  if (options.value === options.actions.displayedValue) {
    return;
  }
  matchLiteral(options.value, {
    private: () => {
      _applyPrivateAccess(options.actions);
    },
    restricted: () => {
      _applyRestrictedAccess(options.actions);
    },
    workspace: () => {
      _applyWorkspaceAccess(options.actions);
    },
    public: () => {
      // Public reads never consult `resource_shares`, so selecting this writes
      // no share rows: the anon policy and the `is_public` short-circuit in
      // util__auth_user_may_select_dashboard both fire first. Rewriting shares
      // here would widen EDIT access as a side effect of a READ decision, and
      // would destroy the narrowing the owner gets back on a downgrade.
    },
  });
}

function _applyWorkspaceRole(
  options: Readonly<{
    actions: Readonly<GeneralAccessActions>;
    role: RoleLevel;
  }>,
): void {
  if (options.role === options.actions.workspaceShare?.role) {
    return;
  }
  options.actions.upsertShare({
    workspaceId: options.actions.workspaceId,
    resourceType: options.actions.resourceType,
    resourceId: options.actions.resourceId,
    principalType: "workspace",
    principalId: null,
    role: options.role,
  });
}

function _createMakePrivateConfirmation(
  actions: Readonly<GeneralAccessActions>,
): MakePrivateConfirmation {
  return {
    isOpen: actions.isConfirmingPrivate,
    copy: makePrivateConfirmCopy({
      ..._getPrivateAccessLoss(actions),
      resourceName: actions.resourceName,
      app: appLabel(getAppTypeFromResourceType(actions.resourceType)),
      isPubliclyPublished: actions.isPubliclyPublished,
    }),
    onConfirm: () => {
      actions.setIsConfirmingPrivate(false);
      _applyGeneralAccessChange({ actions, value: "private" });
    },
    onCancel: () => {
      actions.setIsConfirmingPrivate(false);
    },
  };
}

function _createGeneralAccessControl(
  options: Readonly<{
    actions: Readonly<GeneralAccessActions>;
    isBusy: boolean;
  }>,
): GeneralAccessControl {
  return {
    displayedValue: options.actions.displayedValue,
    isOwner: options.actions.isOwner,
    isBusy: options.isBusy,
    onChange: (value) => {
      if (
        value === "private" &&
        _doesMakingPrivateNeedConfirmation(options.actions)
      ) {
        options.actions.setIsConfirmingPrivate(true);
        return;
      }
      _applyGeneralAccessChange({ actions: options.actions, value });
    },
    onWorkspaceRoleChange: (role) => {
      return _applyWorkspaceRole({ actions: options.actions, role });
    },
    makePrivateConfirmation: _createMakePrivateConfirmation(options.actions),
  };
}

/** Coordinates persisted and intent-only General access changes. */
export function useGeneralAccessControl(
  options: Readonly<UseGeneralAccessControlOptions>,
): GeneralAccessControl {
  const { t } = useLingui();
  const currentUser = useCurrentUser();
  const [wantsRestricted, setWantsRestricted] = useState(false);
  const [isConfirmingPrivate, setIsConfirmingPrivate] = useState(false);
  const [makePrivate, isMakingPrivate] =
    ResourceShareClient.useMakeResourcePrivate({
      queriesToInvalidate: [options.queryKey],
      onError: () => {
        notifyError({
          title: t`Could not make private`,
          message: t`Please try again.`,
        });
      },
      onSuccess: () => {
        setWantsRestricted(false);
      },
    });
  const derivedValue = options.sharingState
    ? GeneralAccessModule.fromResourceState({
        ...options.sharingState,
        isPublicSelected: options.isPublicPublishTargeted,
      })
    : "private";
  const displayedValue =
    derivedValue === "private" && wantsRestricted ? "restricted" : derivedValue;
  const actionOptions = {
    ...options,
    derivedValue,
    displayedValue,
    isOwner:
      currentUser?.id !== undefined &&
      options.sharingState?.ownerId === currentUser.id,
    makePrivate,
    setWantsRestricted,
    isConfirmingPrivate,
    setIsConfirmingPrivate,
  };
  return _createGeneralAccessControl({
    actions: actionOptions,
    isBusy: isMakingPrivate || options.isSharingStateFetching,
  });
}
