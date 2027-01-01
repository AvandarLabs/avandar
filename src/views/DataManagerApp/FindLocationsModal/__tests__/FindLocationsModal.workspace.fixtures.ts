/**
 * The workspace on screen in the Find locations tests. It imports nothing the
 * window uses, because `vi.mock` loads it in place of a hook of the window.
 */
import { useSyncExternalStore } from "react";
import { act } from "@/test-utils";
import { TEST_WORKSPACE_ID } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import type { Workspace } from "$/models/Workspace/Workspace";

let currentWorkspaceId = TEST_WORKSPACE_ID;
const workspaceListeners = new Set<() => void>();

/** Stands in for `useCurrentWorkspace`, for `vi.mock` of that hook. */
export function useTestWorkspace(): { id: Workspace.Id } {
  const id = useSyncExternalStore(
    (listener) => {
      workspaceListeners.add(listener);
      return () => {
        workspaceListeners.delete(listener);
      };
    },
    () => {
      return currentWorkspaceId;
    },
  );
  return { id };
}

/** Moves the person to another workspace, with the window still open. */
export function switchTestWorkspace(workspaceId: Workspace.Id): void {
  act(() => {
    currentWorkspaceId = workspaceId;
    workspaceListeners.forEach((listener) => {
      listener();
    });
  });
}

/** Brings the person back to the workspace of the test dataset. */
export function resetTestWorkspace(): void {
  currentWorkspaceId = TEST_WORKSPACE_ID;
}
