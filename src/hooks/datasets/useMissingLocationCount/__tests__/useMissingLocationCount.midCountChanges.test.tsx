import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  DATASET_ID,
  makeCollected,
  mocks,
  readLocations,
  renderCount,
  renderCounting,
  SETTINGS_RETIREMENTS,
  settle,
  setUpCountTest,
  tearDownCountTest,
  waitForCollections,
  WORKSPACE_ID,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, waitFor } from "@/test-utils";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpCountTest();
});

afterEach(tearDownCountTest);

describe("useMissingLocationCount when locations change during a count", () => {
  const changedError = new Error(
    "Location settings changed while collecting addresses",
  );

  it("counts again when the found locations were read again", async () => {
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));
    mocks.collectAddressChains.mockImplementationOnce(async () => {
      await readLocations();
      throw changedError;
    });

    const { result } = renderCount();
    await waitFor(() => {
      expect(result.current).toEqual({
        missingAddressCount: 5,
        isLoading: false,
      });
    });

    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it.each(SETTINGS_RETIREMENTS)(
    "counts again when the count fails because %s",
    async (_change, retireSettings) => {
      const { result, shownCounts, firstCount } = await renderCounting();
      mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

      act(retireSettings);
      firstCount.reject(changedError);
      await waitFor(() => {
        expect(result.current.missingAddressCount).toBe(5);
      });
      await settle();

      expect(shownCounts).toEqual([0, 5]);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
    },
  );

  it("stops trying when the found locations change during every count", async () => {
    mocks.collectAddressChains.mockImplementation(async () => {
      harness.queryClient.removeQueries({
        queryKey: ["GeocodedAddressClient"],
      });
      await readLocations();
      throw changedError;
    });

    const { result } = renderCount();
    await waitForCollections(4);
    await settle();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(4);
  });

  it("does not ask again once access was refused", async () => {
    mocks.collectAddressChains.mockImplementation(async () => {
      await readLocations();
      throw new WorkspaceRelationsDeniedError({
        workspaceId: WORKSPACE_ID,
        deniedDatasetIds: [DATASET_ID],
      });
    });

    renderCount();
    await waitForCollections(1);
    await settle();

    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });
});
