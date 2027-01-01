import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111" as Workspace.Id;
const USER_A = "00000000-0000-4000-8000-000000000001" as User.Id;

describe("LocationReadScopeGuard", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    LocationReadScope.resetForTest();
    LocationReadScope.setDependenciesForTest({
      queryClient,
      duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
      waitForPlatform: async () => {
        return "web";
      },
      isDesktop: () => {
        return false;
      },
    });
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
  });

  afterEach(async () => {
    await LocationReadScope.flushPendingCleanups();
    LocationReadScope.resetForTest();
    queryClient.clear();
  });

  it("detaches scope and parent listeners before firing abort listeners on dispose", () => {
    const parentController = new AbortController();
    const events: string[] = [];
    const realSubscribe = LocationReadScope.subscribe;
    let scopeListenerCalls = 0;
    const subscribeSpy = vi
      .spyOn(LocationReadScope, "subscribe")
      .mockImplementationOnce((listener) => {
        const realUnsubscribe = realSubscribe((event) => {
          scopeListenerCalls += 1;
          listener(event);
        });
        return () => {
          events.push("unsubscribe");
          realUnsubscribe();
        };
      });
    const removeParentSpy = vi.spyOn(
      parentController.signal,
      "removeEventListener",
    );
    try {
      const guard = LocationReadScopeGuard.createAbortGuard({
        isScopeCurrent: () => {
          return true;
        },
        parentSignal: parentController.signal,
      });
      let sawParentListenerRemoved = false;
      guard.signal.addEventListener("abort", () => {
        events.push("abort");
        sawParentListenerRemoved = removeParentSpy.mock.calls.length === 1;
        LocationReadScope.revokeWorkspace(WORKSPACE_ID);
      });

      guard.dispose();

      expect(events).toEqual(["unsubscribe", "abort"]);
      expect(sawParentListenerRemoved).toBe(true);
      expect(scopeListenerCalls).toBe(0);
      expect(guard.signal.aborted).toBe(true);
      expect(guard.isCurrent()).toBe(false);
    } finally {
      removeParentSpy.mockRestore();
      subscribeSpy.mockRestore();
    }
  });
});
