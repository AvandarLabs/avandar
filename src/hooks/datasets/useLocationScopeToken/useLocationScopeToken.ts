import { useSyncExternalStore } from "react";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * A token for the access the signed-in person has to a dataset right now.
 * Undefined while nobody is signed in.
 *
 * It changes, and the caller renders again, as soon as the session or access
 * to the workspace or dataset changes. So a component that stays mounted can
 * key what it reads by this token, and hide what it read under an older one.
 */
export function useLocationScopeToken(
  options: Readonly<{ datasetId: Dataset.Id; workspaceId: Workspace.Id }>,
): string | undefined {
  const getToken = () => {
    return LocationReadScopeGuard.getToken(options);
  };
  return useSyncExternalStore(LocationReadScope.subscribe, getToken, getToken);
}
