import { useQuery } from "@tanstack/react-query";
import { Permissions } from "$/models/Permissions/Permissions";
import { createServerApiClient } from "$/ServerApiClient/createServerApiClient";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { UserClient } from "@/clients/UserClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { Logger } from "@/utils/Logger";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";

type Permissions = {
  canEdit: boolean;
  canCopy: boolean;
};

type MenuPermissions = Permissions & {
  canCreate: boolean;
  isChecking: boolean;
  isUnavailable: boolean;
};

function useCanCreate(active: boolean): boolean {
  const userId = useCurrentUser()?.id;
  const { id: workspaceId, ownerId } = useCurrentWorkspace();
  const owner = userId !== undefined && ownerId === userId;
  const [, , roles] = PermissionsClient.useGetMemberAppRoles({
    workspaceId,
    userId,
    // A workspace admin can change the member's role between menu openings.
    useQueryOptions: { enabled: active && !!userId && !owner, staleTime: 0 },
  });
  if (owner || !roles.isSuccess || roles.fetchStatus !== "idle") {
    return owner;
  }
  return Permissions.rolesMatrixHasPermission({
    roles: roles.data,
    permissionKey: "data_pages__can_edit_data_page",
  });
}

async function _readPermissions(
  dataPageId: DataPageRow["dataPage"]["id"],
): Promise<Permissions> {
  try {
    const [canEdit, hasDraftGrant] = await Promise.all([
      UserClient.canAccessResource({
        resourceId: dataPageId,
        resourceType: "data_page",
        minRole: "editor",
      }),
      createServerApiClient().rpc<boolean>(
        "data_pages__auth_user_has_draft_grant",
        { p_data_page_id: dataPageId },
      ),
    ]);
    return { canEdit, canCopy: canEdit && hasDraftGrant === true };
  } catch (error) {
    Logger.error(error, {
      devMsg: "Could not check the page's permissions",
    });
    throw error;
  }
}

/** Gives DataPageRowMenu the edit and copy permissions for an open row menu. */
export function useCanEditDataPage(
  options: Readonly<{ row: DataPageRow; isOpen: boolean }>,
): MenuPermissions {
  const { row, isOpen } = options;
  const accountId = useCurrentUser()?.id;
  const isOnline = useIsOnline();
  const canCreate = useCanCreate(isOpen && isOnline);
  const {
    dataPage: { id: dataPageId },
    isKnownToBeEditable: known,
  } = row;
  const permission = useQuery({
    queryKey: ["data-page-row-permissions", dataPageId, accountId],
    enabled: isOpen && isOnline && !known && accountId !== undefined,
    // An editor can lose the draft grant between openings of the menu.
    staleTime: 0,
    retry: false,
    networkMode: "always",
    meta: { persist: false },
    queryFn: (): Promise<Permissions> => {
      return _readPermissions(dataPageId);
    },
  });

  return {
    canEdit: known || permission.data?.canEdit === true,
    canCopy: canCreate && (known || permission.data?.canCopy === true),
    canCreate,
    isChecking: isOnline && !known && permission.isFetching,
    isUnavailable: !isOnline || (!known && (!accountId || permission.isError)),
  };
}
