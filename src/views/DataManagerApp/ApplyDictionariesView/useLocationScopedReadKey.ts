import { useState, useSyncExternalStore } from "react";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Scoped key and liveness check returned by `useLocationScopedReadKey`. */
export type LocationScopedReadKey = Readonly<{
  key: string | undefined;
  isScopeCurrent: () => boolean;
}>;

function _shouldAdoptScope(
  options: Readonly<{
    previous: Readonly<{
      inputSignature: string | undefined;
      scopeToken: string | undefined;
    }>;
    inputSignature: string | undefined;
    scopeToken: string | undefined;
  }>,
): boolean {
  const { previous, inputSignature, scopeToken } = options;
  if (previous.inputSignature === inputSignature) {
    return false;
  }
  return (
    inputSignature === undefined ||
    previous.inputSignature === undefined ||
    previous.scopeToken === scopeToken
  );
}

function useCurrentScopeToken(
  options: Readonly<{
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id | undefined;
  }>,
): string | undefined {
  const getSnapshot = (): string | undefined => {
    return LocationReadScopeGuard.getToken(options);
  };
  return useSyncExternalStore(
    LocationReadScope.subscribe,
    getSnapshot,
    getSnapshot,
  );
}

/**
 * Binds a raw-read input signature to the `LocationReadScope` generation it
 * arrived under. A later sign-out, membership revocation, or owner switch
 * drops the key to `undefined` without restarting the read until inputs clear
 * to `undefined` and fresh verified inputs arrive under the new scope.
 *
 * Used by `useDatasetProfiles`, `usePreviewRows`, `useUnmatchedValues`, and
 * `useUnlabeledValueCount` so `ava_raw_` reads never restart on stale columns
 * or flash stale data across access changes.
 */
export function useLocationScopedReadKey(
  options: Readonly<{
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id | undefined;
    inputSignature: string | undefined;
  }>,
): LocationScopedReadKey {
  const { workspaceId, datasetId, inputSignature } = options;
  const scopeToken = useCurrentScopeToken({ workspaceId, datasetId });
  const [accepted, setAccepted] = useState(() => {
    return { inputSignature, scopeToken };
  });
  let acceptedScopeToken = accepted.scopeToken;
  if (_shouldAdoptScope({ previous: accepted, inputSignature, scopeToken })) {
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
    isScopeCurrent: () => {
      return (
        activeScopeToken !== undefined &&
        LocationReadScopeGuard.getToken({ workspaceId, datasetId }) ===
          activeScopeToken
      );
    },
  };
}
