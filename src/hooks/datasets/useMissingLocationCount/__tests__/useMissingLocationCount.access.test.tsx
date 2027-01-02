import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  ACCESS_ENDINGS,
  DATASET_ID,
  getCachedCounts,
  makeCollected,
  mocks,
  OTHER_WORKSPACE_ID,
  renderCount,
  renderCounted,
  renderCounting,
  settle,
  setUpCountTest,
  tearDownCountTest,
  waitForCollections,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, waitFor } from "@/test-utils";
import { createGeocodingBindingFixture } from "@/test-utils/createGeocodingBindingFixture";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpCountTest();
});

afterEach(tearDownCountTest);

describe("useMissingLocationCount while mounted across access changes", () => {
  it.each(ACCESS_ENDINGS)(
    "hides a count at once when %s",
    async (_change, endAccess) => {
      const { result, shownCounts } = await renderCounted();

      act(endAccess);

      expect(result.current.missingAddressCount).toBe(0);
      await settle();
      expect(shownCounts).toEqual([0]);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
    },
  );

  it.each(ACCESS_ENDINGS)(
    "never shows a count that answers after %s",
    async (_change, endAccess) => {
      const { shownCounts, firstCount } = await renderCounting();

      act(endAccess);
      firstCount.resolve(makeCollected(37));
      await settle();

      expect(shownCounts).toEqual([0]);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
    },
  );

  it("does not show one workspace's count in another", async () => {
    const { result, rerender, shownCounts } = await renderCounted();

    mocks.workspaceId = OTHER_WORKSPACE_ID;
    rerender();
    await settle();

    expect(result.current.missingAddressCount).toBe(0);
    expect(shownCounts).toEqual([0]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });

  it("counts again in the same person's new session, ignoring the old one's answer", async () => {
    const { result, shownCounts, firstCount } = await renderCounting();
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    act(() => {
      LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
    });
    firstCount.resolve(makeCollected(37));
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    await settle();

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("waits for settings read after access came back before counting again", async () => {
    const { result, shownCounts } = await renderCounted();
    const newSettings = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValueOnce(newSettings.promise);
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    act(() => {
      LocationReadScope.revoke(DATASET_ID);
    });
    act(() => {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID);
    });
    await settle();
    expect(result.current).toEqual({ missingAddressCount: 0, isLoading: true });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);

    newSettings.resolve(createGeocodingBindingFixture());
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("recovers one current count when a reconnect interrupts the first one", async () => {
    const { result, shownCounts, firstCount } = await renderCounting();
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    act(() => {
      LocationReadScope.onReconnect();
    });
    firstCount.resolve(makeCollected(37));
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    await settle();

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("recovers one current count when a reconnect makes the first one fail", async () => {
    const { result, shownCounts, firstCount } = await renderCounting();
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    act(() => {
      LocationReadScope.onReconnect();
    });
    firstCount.reject(new LocationReadScopeError("dataset-epoch-mismatch"));
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("stops trying when every count is interrupted", async () => {
    mocks.collectAddressChains.mockImplementation(async () => {
      throw new LocationReadScopeError("dataset-epoch-mismatch");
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

  it("does not show a count whose settings were withdrawn as it finished", async () => {
    const { shownCounts, firstCount } = await renderCounting();
    const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
    harness.getBindingMock.mockResolvedValue(
      createGeocodingBindingFixture({ country_code: "ec" }),
    );
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    // Both happen before the page can render what either one changed.
    await act(async () => {
      firstCount.resolve(makeCollected(37));
      void harness.queryClient.invalidateQueries({ queryKey });
      await firstCount.promise;
    });
    await waitFor(() => {
      expect(shownCounts.at(-1)).toBe(5);
    });

    expect(shownCounts).toEqual([0, 5]);
    expect(getCachedCounts()).toEqual([{ missingAddressCount: 5 }]);
    expect(mocks.collectAddressChains).toHaveBeenLastCalledWith(
      expect.objectContaining({ countryName: "Ecuador" }),
    );
  });
});
