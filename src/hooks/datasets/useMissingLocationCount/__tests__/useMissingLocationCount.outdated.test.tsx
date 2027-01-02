import { focusManager, onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  COLUMNS_KEY,
  makeCollected,
  mocks,
  readLocations,
  renderCounted,
  SETTINGS_RETIREMENTS,
  settle,
  setUpCountTest,
  tearDownCountTest,
  waitForCollections,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, waitFor } from "@/test-utils";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

/** What can stop a retry before it starts, and what lets it go on. */
const PAUSES: ReadonlyArray<[string, () => void, () => void]> = [
  [
    "the device is offline",
    () => {
      onlineManager.setOnline(false);
    },
    () => {
      onlineManager.setOnline(true);
    },
  ],
  [
    "the page is hidden",
    () => {
      focusManager.setFocused(false);
    },
    () => {
      focusManager.setFocused(true);
    },
  ],
];

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpCountTest();
});

afterEach(async () => {
  await tearDownCountTest();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
});

describe("useMissingLocationCount after a finished count is outdated", () => {
  it.each(SETTINGS_RETIREMENTS)(
    "counts again, and never shows the old count, when %s",
    async (_change, retireSettings) => {
      const { result, shownCounts } = await renderCounted();
      mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

      act(retireSettings);
      await waitFor(() => {
        expect(result.current.missingAddressCount).toBe(5);
      });
      await settle();

      expect(shownCounts).toEqual([0, 5]);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
    },
  );

  it("does not count again because counting read the locations itself", async () => {
    mocks.collectAddressChains.mockImplementation(async () => {
      await readLocations();
      return makeCollected(37);
    });

    const { result } = await renderCounted();
    await settle();

    expect(result.current).toEqual({
      missingAddressCount: 37,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });
});

describe("useMissingLocationCount while a retry is paused", () => {
  it.each(PAUSES)(
    "hides the last count, and reports loading, while %s",
    async (_reason, pause, resume) => {
      const { result } = await renderCounted();
      mocks.collectAddressChains.mockResolvedValue(makeCollected(5));
      mocks.collectAddressChains.mockRejectedValueOnce(
        new LocationReadScopeError("dataset-epoch-mismatch"),
      );

      act(() => {
        pause();
        void invalidateDatasetRowQueries(harness.queryClient);
      });
      await waitForCollections(2);
      await settle();
      expect(result.current).toEqual({
        missingAddressCount: 0,
        isLoading: true,
      });

      act(resume);
      await waitFor(() => {
        expect(result.current).toEqual({
          missingAddressCount: 5,
          isLoading: false,
        });
      });
    },
  );

  it.each(PAUSES)(
    "hides the last count while reading the columns waits because %s",
    async (_reason, pause, resume) => {
      harness.queryClient.setQueryDefaults(COLUMNS_KEY, {
        retry: 1,
        retryDelay: 0,
      });
      const { result } = await renderCounted();
      mocks.getColumns.mockRejectedValueOnce(new Error("unavailable"));

      act(() => {
        pause();
        void harness.queryClient.invalidateQueries({ queryKey: COLUMNS_KEY });
      });
      await settle();
      expect(result.current).toEqual({
        missingAddressCount: 0,
        isLoading: true,
      });

      act(resume);
      await waitFor(() => {
        expect(result.current.missingAddressCount).toBe(37);
      });
    },
  );
});
