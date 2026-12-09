import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import type { Database } from "$/types/database.types";

/** Public type for resource type for role. */
export type ResourceTypeForRole = Database["public"]["Enums"]["resource_type"];

/**
 * Effective role for the signed-in user on a dashboard or dataset row.
 *
 * @param options.resourceType Resource kind for SQL resolution.
 * @param options.resourceId Primary key of the resource.
 * @returns Tuple of role (null when RPC reports no access), loading flag,
 *   and whether the role query failed.
 */
export function useResourceRole(options: {
  resourceType: ResourceTypeForRole;
  resourceId: string | undefined;
}): readonly [
  Database["public"]["Enums"]["role_level"] | null | undefined,
  boolean,
  boolean,
] {
  const user = useCurrentUser();
  const { resourceType, resourceId } = options;
  const [data, isLoading, query] =
    PermissionsClient.useGetResourceEffectiveRole({
      resourceType,
      resourceId: resourceId ?? "",
      useQueryOptions: {
        enabled: !!resourceId && !!user?.id,
        staleTime: 30_000,
      },
    });
  return [data, isLoading, query.isError] as const;
}
