import { makeObject, propEq, propNotEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { ResourceShareClient } from "@/clients/permissions/ResourceShareClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { buildShareSummary } from "../buildShareSummary/buildShareSummary";
import { useGeneralAccessControl } from "../useGeneralAccessControl";
import { makeDisplaySharesFromSharingState } from "./makeDisplaySharesFromSharingState";
import { makeShareRowCallbacks } from "./makeShareRowCallbacks";
import { useResourceShareMutations } from "./useResourceShareMutations";
import type { RoleLevel } from "$/models/Permissions/Permissions.types";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types";
import type { SummarySpan } from "../buildShareSummary/buildShareSummary";
import type { DisplayShare } from "../SharePrincipalList";
import type { ShareResourcePublishing } from "../ShareResourceModal.types";
import type { ShareRowCallbacks } from "./makeShareRowCallbacks";
import type {
  ResourceShareRow,
  ResourceSharingState,
  ResourceType,
} from "@/clients/permissions/ResourceShareClient";
import type { I18n } from "@lingui/core";

/** One entry in the "add a person or group" combobox. */
type PrincipalOption = { value: string; label: string };

/** Public type for share resource modal state. */
export type ShareResourceModalState = ShareRowCallbacks & {
  /**
   * True until the sharing rows AND both principal lookups have landed. Every
   * row's label comes from those lookups, so rendering earlier would flash
   * placeholder names and an incomplete Add list.
   */
  isLoading: boolean;
  generalAccess: ReturnType<typeof useGeneralAccessControl>;
  /** `null` when no workspace-wide share row exists. */
  workspaceShareRole: RoleLevel | null;
  memberOptions: PrincipalOption[];
  groupOptions: PrincipalOption[];
  isAddingPrincipal: boolean;
  /** Owner first, then users, then groups; each alphabetical. */
  displayShares: DisplayShare[];
  summarySpans: SummarySpan[];
};

type UseShareModalOptions = Readonly<{
  resourceName: string;
  resourceType: ResourceType;
  resourceId: string;
  publishing: ShareResourcePublishing | undefined;
}>;

function _getDirectShares(
  sharingState: ResourceSharingState | undefined,
): ResourceShareRow[] {
  // Excludes the workspace-wide row (the dropdown owns that one) and any
  // explicit share for the owner, which the read-only Owner row shadows.
  return (sharingState?.shares ?? [])
    .filter(propNotEq("principalType", "workspace"))
    .filter((share) => {
      return !(
        share.principalType === "user" &&
        share.principalId === sharingState?.ownerId
      );
    });
}

type BuildDerivedShareViewOptions = {
  sharingState: ResourceSharingState | undefined;
  workspaceShare: ResourceShareRow | undefined;
  resourceType: ResourceType;
  resourceId: string;
  workspaceId: WorkspaceId;
  workspaceName: string;
  publishing: ShareResourcePublishing | undefined;
  members: WorkspaceMemberProfile[] | undefined;
  userById: Readonly<Record<string, string>>;
  groupById: Readonly<Record<string, string>>;
  i18n: I18n;
};

function _buildDerivedShareView(
  options: Readonly<BuildDerivedShareViewOptions>,
): { displayShares: DisplayShare[]; summarySpans: SummarySpan[] } {
  const { sharingState, workspaceShare, publishing } = options;
  if (!sharingState) {
    return { displayShares: [], summarySpans: [] };
  }
  const directShares = _getDirectShares(sharingState);
  return {
    displayShares: makeDisplaySharesFromSharingState({
      sharingState,
      resourceType: options.resourceType,
      resourceId: options.resourceId,
      workspaceId: options.workspaceId,
      directShares,
      userById: options.userById,
      groupById: options.groupById,
      members: options.members,
      i18n: options.i18n,
    }),
    summarySpans: buildShareSummary({
      shares: directShares,
      isRestricted: sharingState.isRestricted,
      workspaceShareRole: workspaceShare?.role ?? null,
      resourceType: options.resourceType,
      workspaceName: options.workspaceName,
      userById: options.userById,
      groupById: options.groupById,
      // The persisted value, not the target: this sentence states what IS
      // true of the resource. A draft whose owner has just picked "Anyone
      // with the link" is not published on the web, and saying so would be
      // false reassurance. The pending change is reported by the status
      // alert, which exists to say exactly that.
      publication: publishing ? publishing.currentVisibility : undefined,
    }),
  };
}

type SharePrincipalLookups = {
  members: WorkspaceMemberProfile[] | undefined;
  userById: Record<string, string>;
  groupById: Record<string, string>;
  memberOptions: PrincipalOption[];
  groupOptions: PrincipalOption[];
  isLoadingLookups: boolean;
};

function useSharePrincipalLookups(
  workspaceId: WorkspaceId,
): SharePrincipalLookups {
  const [members, isLoadingMembers] = WorkspaceClient.useGetUsersForWorkspace({
    workspaceId,
    useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
  });
  const [userGroups, isLoadingUserGroups] = PermissionsClient.useGetUserGroups({
    workspaceId,
    useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
  });
  const userById = useMemo((): Record<string, string> => {
    return makeObject(members ?? [], {
      key: "userId",
      valueFn: (member): string => {
        return member.displayName || member.fullName;
      },
    });
  }, [members]);
  const groupById = useMemo((): Record<string, string> => {
    return makeObject(userGroups ?? [], { key: "id", valueKey: "name" });
  }, [userGroups]);
  return {
    members,
    userById,
    groupById,
    memberOptions: (members ?? []).map((member) => {
      return {
        value: member.userId,
        label: member.displayName || member.fullName,
      };
    }),
    groupOptions: (userGroups ?? []).map((group) => {
      return { value: group.id, label: group.name };
    }),
    isLoadingLookups: isLoadingMembers || isLoadingUserGroups,
  };
}

type ShareModalRemoteData = {
  sharingState: ResourceSharingState | undefined;
  isLoadingState: boolean;
  workspaceShare: ResourceShareRow | undefined;
  mutations: ReturnType<typeof useResourceShareMutations>;
  generalAccess: ReturnType<typeof useGeneralAccessControl>;
};

/** The workspace-wide share row, which the general access dropdown reads. */
function _findWorkspaceShare(
  sharingState: ResourceSharingState | undefined,
): ResourceSharingState["shares"][number] | undefined {
  return sharingState?.shares.find(propEq("principalType", "workspace"));
}

/** Reads the resource's sharing state, with the key that invalidates it. */
function useSharingStateQuery({
  workspaceId,
  resourceType,
  resourceId,
}: Readonly<
  { workspaceId: WorkspaceId } & Pick<
    UseShareModalOptions,
    "resourceType" | "resourceId"
  >
>): {
  queryKey: ReturnType<
    typeof ResourceShareClient.QueryKeys.getResourceSharingState
  >;
  sharingState: ResourceSharingState | undefined;
  isLoadingState: boolean;
  isSharingStateFetching: boolean;
} {
  const queryKey = ResourceShareClient.QueryKeys.getResourceSharingState({
    workspaceId,
    resourceType,
    resourceId,
  });
  const [sharingState, isLoadingState, sharingStateQuery] =
    ResourceShareClient.useGetResourceSharingState({
      workspaceId,
      resourceType,
      resourceId,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  return {
    queryKey,
    sharingState,
    isLoadingState,
    isSharingStateFetching: sharingStateQuery.isFetching,
  };
}

function useShareModalRemoteData({
  options,
  workspaceId,
}: Readonly<{
  options: UseShareModalOptions;
  workspaceId: WorkspaceId;
}>): ShareModalRemoteData {
  const { resourceName, resourceType, resourceId, publishing } = options;
  const { queryKey, sharingState, isLoadingState, isSharingStateFetching } =
    useSharingStateQuery({ workspaceId, resourceType, resourceId });
  const workspaceShare = _findWorkspaceShare(sharingState);
  const mutations = useResourceShareMutations([queryKey]);
  const generalAccess = useGeneralAccessControl({
    resourceName,
    resourceType,
    resourceId,
    workspaceId,
    sharingState,
    workspaceShare,
    queryKey,
    isSharingStateFetching,
    upsertShare: mutations.upsertShare,
    deleteShare: mutations.deleteShare,
    setRestricted: mutations.setRestricted,
    // Two flags, deliberately not one. The dropdown follows the PENDING
    // target so a pick does not snap back mid-request; the "Make private"
    // warning follows what is PUBLISHED, because revoking shares leaves a
    // public dashboard world-readable no matter what the dropdown now says.
    isPublicPublishTargeted: publishing?.targetVisibility === "public",
    isPubliclyPublished: publishing?.currentVisibility === "public",
    // The dropdown moves the publish target and writes share state. It never
    // writes visibility: the footer button does that.
    onAccessChosen: publishing?.onGeneralAccessChange,
  });
  return {
    sharingState,
    isLoadingState,
    workspaceShare,
    mutations,
    generalAccess,
  };
}

/**
 * Every query, mutation and derived list behind `ShareResourceModal`.
 *
 * Kept out of the component so the component is composition only: this hook
 * holds four reads, three writes with their error handling, the two principal
 * lookups the row labels come from, and the general-access wiring.
 */
export function useShareResourceModalState(
  options: UseShareModalOptions,
): ShareResourceModalState {
  const { resourceType, resourceId, publishing } = options;
  const { i18n } = useLingui();
  const workspace = useCurrentWorkspace();
  const workspaceId = workspace.id as WorkspaceId;
  const lookups = useSharePrincipalLookups(workspaceId);
  const remote = useShareModalRemoteData({ options, workspaceId });
  const derived = _buildDerivedShareView({
    sharingState: remote.sharingState,
    workspaceShare: remote.workspaceShare,
    resourceType,
    resourceId,
    workspaceId,
    workspaceName: workspace.name,
    publishing,
    members: lookups.members,
    userById: lookups.userById,
    groupById: lookups.groupById,
    i18n,
  });

  return {
    isLoading:
      remote.isLoadingState || !remote.sharingState || lookups.isLoadingLookups,
    generalAccess: remote.generalAccess,
    workspaceShareRole: remote.workspaceShare?.role ?? null,
    memberOptions: lookups.memberOptions,
    groupOptions: lookups.groupOptions,
    isAddingPrincipal: remote.mutations.isUpserting,
    displayShares: derived.displayShares,
    summarySpans: derived.summarySpans,
    ...makeShareRowCallbacks({
      workspaceId,
      resourceType,
      resourceId,
      mutations: remote.mutations,
    }),
  };
}
