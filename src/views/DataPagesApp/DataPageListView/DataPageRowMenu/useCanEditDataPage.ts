import { useQuery } from "@tanstack/react-query";
import { createServerApiClient } from "$/ServerApiClient/createServerApiClient";
import { UserClient } from "@/clients/UserClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { Logger } from "@/utils/Logger";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";

type Permissions = {
  canEdit: boolean;
  canCopy: boolean;
};

type MenuPermissions = Permissions & {
  isChecking: boolean;
  isUnavailable: boolean;
};

/** Gives DataPageRowMenu the edit and copy permissions for an open row menu. */
export function useCanEditDataPage(
  options: Readonly<{ row: DataPageRow; isOpen: boolean }>,
): MenuPermissions {
  const { row, isOpen } = options;
  const accountId = useCurrentUser()?.id;
  const isOnline = useIsOnline();
  const { id: dataPageId } = row.dataPage;
  const known = row.isKnownToBeEditable;
  const permission = useQuery({
    queryKey: ["data-page-row-permissions", dataPageId, accountId],
    enabled: isOpen && isOnline && !known && accountId !== undefined,
    // An editor can lose the draft grant between openings of the menu.
    staleTime: 0,
    retry: false,
    networkMode: "always",
    meta: { persist: false },
    queryFn: async (): Promise<Permissions> => {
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
    },
  });

  return {
    canEdit: known || permission.data?.canEdit === true,
    canCopy: known || permission.data?.canCopy === true,
    isChecking: isOnline && !known && permission.isFetching,
    isUnavailable:
      !isOnline || (!known && (accountId === undefined || permission.isError)),
  };
}
