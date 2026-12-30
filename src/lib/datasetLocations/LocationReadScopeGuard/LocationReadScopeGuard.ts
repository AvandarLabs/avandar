import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Abort controller and listener lifecycle tied to `LocationReadScope`. */
export type LocationScopeGuard = Readonly<{
  signal: AbortSignal;
  isCurrent: () => boolean;
  stopListening: () => void;
  dispose: () => void;
}>;

function _getToken(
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

function _createAbortGuard(
  options: Readonly<{
    isScopeCurrent: () => boolean;
    parentSignal?: AbortSignal;
  }>,
): LocationScopeGuard {
  let isActive = true;
  const controller = new AbortController();
  const { isScopeCurrent, parentSignal } = options;
  const isCurrent = (): boolean => {
    return isActive && !controller.signal.aborted && isScopeCurrent();
  };
  let unsubscribe = (): void => {};
  const stopListening = (): void => {
    unsubscribe();
    parentSignal?.removeEventListener("abort", dispose);
  };
  const dispose = (): void => {
    isActive = false;
    controller.abort();
    stopListening();
  };
  unsubscribe = LocationReadScope.subscribe(() => {
    if (!isCurrent()) {
      dispose();
    }
  });
  if (parentSignal?.aborted || !isScopeCurrent()) {
    dispose();
  } else {
    parentSignal?.addEventListener("abort", dispose, { once: true });
  }
  return { signal: controller.signal, isCurrent, stopListening, dispose };
}

/**
 * Shared scope token and abort-guard helpers for raw-value readers that depend
 * on `LocationReadScope`.
 *
 * Use it in raw profiling, preview, unmatched-value, and code-list count hooks
 * so cache keys and `AbortSignal` lifetimes stay bound to the active
 * authenticated session, workspace epoch, and dataset epoch.
 */
export const LocationReadScopeGuard = {
  /** Active auth generation and epoch token, or `undefined` when signed out. */
  getToken: _getToken,
  /** Creates a scope-linked `AbortController` guard with listener cleanup. */
  createAbortGuard: _createAbortGuard,
};
