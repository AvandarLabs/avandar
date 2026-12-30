import { useState, useSyncExternalStore } from "react";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

type AcceptedReadScope = Readonly<{
  inputSignature: string | undefined;
  scopeToken: string | undefined;
}>;

/** Scoped key and liveness check returned by `useLocationScopedReadKey`. */
export type LocationScopedReadKey = Readonly<{
  key: string | undefined;
  scopeToken: string | undefined;
  isScopeCurrent: () => boolean;
}>;

function _getScopeToken(
  options: Readonly<{
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id | undefined;
  }>,
): string | undefined {
  if (LocationReadScope.isSignedOut()) {
    return undefined;
  }
  const generation = LocationReadScope.getSessionGeneration();
  const userId = LocationReadScope.getAuthenticatedUserId() ?? "";
  const workspaceEpoch = LocationReadScope.getWorkspaceEpoch(
    options.workspaceId,
  );
  const datasetEpoch =
    options.datasetId !== undefined
      ? LocationReadScope.getDatasetEpoch(options.datasetId)
      : 0;
  return `${generation}:${userId}:${workspaceEpoch}:${datasetEpoch}`;
}

/**
 * Binds a raw-read input signature to the `LocationReadScope` generation it
 * arrived under. A later sign-out, membership revocation, or owner switch
 * drops the key to `undefined` without restarting the read until fresh
 * verified inputs arrive under the new scope.
 *
 * Used by `useDatasetProfiles`, `usePreviewRows`, and `useUnmatchedValues`
 * so `ava_raw_` reads never restart or flash stale data on access loss.
 */
export function useLocationScopedReadKey(
  options: Readonly<{
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id | undefined;
    inputSignature: string | undefined;
  }>,
): LocationScopedReadKey {
  const { workspaceId, datasetId, inputSignature } = options;
  const getSnapshot = (): string | undefined => {
    return _getScopeToken({ workspaceId, datasetId });
  };
  const scopeToken = useSyncExternalStore(
    LocationReadScope.subscribe,
    getSnapshot,
    getSnapshot,
  );
  const [accepted, setAccepted] = useState<AcceptedReadScope>(() => {
    return { inputSignature, scopeToken };
  });
  let acceptedScopeToken = accepted.scopeToken;
  if (accepted.inputSignature !== inputSignature) {
    acceptedScopeToken = scopeToken;
    setAccepted({ inputSignature, scopeToken });
  }
  const activeScopeToken =
    scopeToken !== undefined && acceptedScopeToken === scopeToken
      ? scopeToken
      : undefined;
  const key =
    activeScopeToken !== undefined && inputSignature !== undefined
      ? `${activeScopeToken}|${inputSignature}`
      : undefined;
  return {
    key,
    scopeToken: activeScopeToken,
    isScopeCurrent: () => {
      return (
        activeScopeToken !== undefined &&
        _getScopeToken({ workspaceId, datasetId }) === activeScopeToken
      );
    },
  };
}
