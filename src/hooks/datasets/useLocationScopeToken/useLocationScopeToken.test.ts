// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { useLocationScopeToken } from "@/hooks/datasets/useLocationScopeToken/useLocationScopeToken";
import { act, cleanup, renderHook } from "@/test-utils";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
});

afterEach(async () => {
  cleanup();
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

function _renderToken() {
  return renderHook(() => {
    return useLocationScopeToken({
      datasetId: LOCATED_DATASET_ID,
      workspaceId: LOCATED_WORKSPACE_ID,
    });
  });
}

describe("useLocationScopeToken", () => {
  it.each([
    [
      "access to the dataset ends",
      () => {
        LocationReadScope.revoke(LOCATED_DATASET_ID);
      },
    ],
    [
      "access to the workspace ends",
      () => {
        LocationReadScope.revokeWorkspace(LOCATED_WORKSPACE_ID);
      },
    ],
    [
      "the same person signs in again",
      () => {
        LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
      },
    ],
  ])("changes at once when %s", (_change, changeAccess) => {
    const { result } = _renderToken();
    const before = result.current;

    act(changeAccess);

    expect(before).toBeDefined();
    expect(result.current).toBeDefined();
    expect(result.current).not.toBe(before);
  });

  it("is undefined while nobody is signed in", () => {
    const { result } = _renderToken();

    act(() => {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    });

    expect(result.current).toBeUndefined();
  });
});
