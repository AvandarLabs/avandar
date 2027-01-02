import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  createDeferred,
  makeCatalogTestDataset,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { useDatasetGeocodingBinding } from "@/hooks/datasets/useDatasetGeocodingBinding/useDatasetGeocodingBinding";
import { act, cleanup, renderHook, waitFor } from "@/test-utils";
import {
  createGeocodingBindingFixture,
  GEOCODING_BINDING_FIXTURE_IDS,
} from "@/test-utils/createGeocodingBindingFixture";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { ReactNode } from "react";

const DATASET_ID = GEOCODING_BINDING_FIXTURE_IDS.datasetId as Dataset.Id;
const WORKSPACE_ID = GEOCODING_BINDING_FIXTURE_IDS.workspaceId as Workspace.Id;
const OTHER_WORKSPACE_ID =
  "8a9b0c1d-2e3f-4a5b-9c6d-7e8f90a1b2c3" as Workspace.Id;

const { openWorkspace } = vi.hoisted(() => {
  return { openWorkspace: { id: "" } };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: openWorkspace.id };
    },
  };
});

let harness: CatalogReadsTestHarness;

function _wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={harness.queryClient}>
      {children}
    </QueryClientProvider>
  );
}

/** Mounts the hook and records the country of every settings it ever showed. */
function _renderBinding() {
  const shownCountries: string[] = [];
  const view = renderHook(
    () => {
      const state = useDatasetGeocodingBinding(DATASET_ID);
      if (state.binding !== undefined) {
        shownCountries.push(state.binding.countryCode);
      }
      return state;
    },
    { wrapper: _wrapper },
  );
  return { ...view, shownCountries };
}

/** Mounts the hook and waits until it shows the settings for Peru. */
async function _renderLoadedBinding() {
  const view = _renderBinding();
  await waitFor(() => {
    expect(view.result.current.binding?.countryCode).toBe("pe");
  });
  view.shownCountries.length = 0;
  return view;
}

function _getQueryKey() {
  return CatalogReads.getGeocodingBindingQuery(DATASET_ID).queryKey;
}

beforeEach(() => {
  openWorkspace.id = WORKSPACE_ID;
  harness = createCatalogReadsTestHarness();
  harness.getDatasetByIdMock.mockResolvedValue(
    makeCatalogTestDataset({ id: DATASET_ID, workspaceId: WORKSPACE_ID }),
  );
  harness.getBindingMock.mockResolvedValue(createGeocodingBindingFixture());
});

afterEach(async () => {
  cleanup();
  onlineManager.setOnline(true);
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

describe("useDatasetGeocodingBinding while reading", () => {
  it("returns the dataset's location settings once they are read", async () => {
    const { result } = _renderBinding();

    await waitFor(() => {
      expect(result.current).toEqual({
        binding: createGeocodingBindingFixture(),
        isLoading: false,
      });
    });
  });

  it("reports loading, and no settings, while the first read is pending", async () => {
    const firstRead = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValueOnce(firstRead.promise);

    const { result } = _renderBinding();
    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalledTimes(1);
    });

    expect(result.current).toEqual({ binding: undefined, isLoading: true });
    firstRead.resolve(createGeocodingBindingFixture());
    await waitFor(() => {
      expect(result.current.binding).toBeDefined();
    });
  });

  it("reports loading while trying again waits for a connection", async () => {
    harness.queryClient.setQueryDefaults(_getQueryKey(), {
      retry: 1,
      retryDelay: 0,
    });
    harness.getBindingMock.mockRejectedValueOnce(new Error("unavailable"));
    onlineManager.setOnline(false);

    const { result } = _renderBinding();
    await waitFor(() => {
      expect(
        harness.queryClient.getQueryState(_getQueryKey())?.fetchStatus,
      ).toBe("paused");
    });
    await waitFor(() => {
      expect(result.current).toEqual({ binding: undefined, isLoading: true });
    });

    act(() => {
      onlineManager.setOnline(true);
    });
    await waitFor(() => {
      expect(result.current.binding).toBeDefined();
    });
  });

  it("withholds cached settings nobody checked access for until the read is authorized", async () => {
    harness.queryClient.setQueryData(
      _getQueryKey(),
      createGeocodingBindingFixture({ country_code: "cl" }),
    );
    const access = createDeferred<Dataset.T>();
    harness.getDatasetByIdMock.mockReturnValueOnce(access.promise);

    const { result, shownCountries } = _renderBinding();
    await waitFor(() => {
      expect(harness.getDatasetByIdMock).toHaveBeenCalledTimes(1);
    });
    expect(result.current).toEqual({ binding: undefined, isLoading: true });

    access.resolve(
      makeCatalogTestDataset({ id: DATASET_ID, workspaceId: WORKSPACE_ID }),
    );
    await waitFor(() => {
      expect(result.current.binding?.countryCode).toBe("pe");
    });
    expect(shownCountries).not.toContain("cl");
  });

  it("caches a dataset that was never set up as null, without an error", async () => {
    harness.getBindingMock.mockResolvedValue(undefined);

    const { result } = _renderBinding();

    await waitFor(() => {
      expect(result.current).toEqual({ binding: undefined, isLoading: false });
    });
    expect(harness.queryClient.getQueryState(_getQueryKey())).toMatchObject({
      status: "success",
      data: null,
    });
  });

  it("stops loading, without settings, when the first read fails", async () => {
    harness.getBindingMock.mockRejectedValue(new Error("unavailable"));

    const { result } = _renderBinding();

    await waitFor(() => {
      expect(result.current).toEqual({ binding: undefined, isLoading: false });
    });
    expect(harness.queryClient.getQueryState(_getQueryKey())?.status).toBe(
      "error",
    );
  });
});

describe("useDatasetGeocodingBinding when read again", () => {
  it("hides the settings it showed when a refresh fails", async () => {
    const { result } = await _renderLoadedBinding();
    harness.getBindingMock.mockRejectedValue(new Error("refresh failed"));

    await act(async () => {
      await harness.queryClient.invalidateQueries({ queryKey: _getQueryKey() });
    });

    await waitFor(() => {
      expect(result.current).toEqual({ binding: undefined, isLoading: false });
    });
    expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
  });

  it("keeps showing verified settings when a refresh fails for being offline", async () => {
    const { result } = await _renderLoadedBinding();
    CatalogReads.setDependenciesForTest({
      isOnline: () => {
        return false;
      },
    });
    harness.getBindingMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await act(async () => {
      await harness.queryClient.refetchQueries({ queryKey: _getQueryKey() });
    });

    expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
    expect(result.current.binding?.countryCode).toBe("pe");
  });

  it("shows replaced settings after a refresh", async () => {
    const { result } = await _renderLoadedBinding();
    harness.getBindingMock.mockResolvedValue(
      createGeocodingBindingFixture({ country_code: "ec" }),
    );

    await act(async () => {
      await harness.queryClient.invalidateQueries({ queryKey: _getQueryKey() });
    });

    await waitFor(() => {
      expect(result.current.binding?.countryCode).toBe("ec");
    });
  });
});

describe("useDatasetGeocodingBinding while mounted across access changes", () => {
  it("withholds another workspace's settings for the same dataset ID", async () => {
    const { result, rerender, shownCountries } = await _renderLoadedBinding();

    openWorkspace.id = OTHER_WORKSPACE_ID;
    rerender();

    expect(result.current.binding).toBeUndefined();
    expect(shownCountries).toEqual([]);
  });

  it("withdraws the settings as soon as access to the dataset ends", async () => {
    const { result, shownCountries } = await _renderLoadedBinding();

    act(() => {
      LocationReadScope.revoke(DATASET_ID);
    });

    expect(result.current).toEqual({ binding: undefined, isLoading: false });
    expect(shownCountries).toEqual([]);
  });

  it("withdraws the settings as soon as the person signs out", async () => {
    const { result, shownCountries } = await _renderLoadedBinding();

    act(() => {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    });

    expect(result.current.binding).toBeUndefined();
    expect(shownCountries).toEqual([]);
  });

  it("reads the settings again once a person who signed out signs back in", async () => {
    const { result, shownCountries } = await _renderLoadedBinding();
    harness.getBindingMock.mockResolvedValue(
      createGeocodingBindingFixture({ country_code: "ec" }),
    );

    act(() => {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    });
    act(() => {
      LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
    });

    await waitFor(() => {
      expect(result.current.binding?.countryCode).toBe("ec");
    });
    expect(new Set(shownCountries)).toEqual(new Set(["ec"]));
  });

  it("shows only newly read settings in the same person's new session", async () => {
    const { result, shownCountries } = await _renderLoadedBinding();
    const newRead = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValueOnce(newRead.promise);
    const generation = LocationReadScope.getSessionGeneration();

    act(() => {
      LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
    });
    expect(LocationReadScope.getSessionGeneration()).toBeGreaterThan(
      generation,
    );
    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
    });
    expect(result.current).toEqual({ binding: undefined, isLoading: true });
    newRead.resolve(createGeocodingBindingFixture({ country_code: "ec" }));

    await waitFor(() => {
      expect(result.current.binding?.countryCode).toBe("ec");
    });
    expect(new Set(shownCountries)).toEqual(new Set(["ec"]));
  });

  it("shows only newly read settings once lost access comes back", async () => {
    const { result, shownCountries } = await _renderLoadedBinding();
    harness.getBindingMock.mockResolvedValue(
      createGeocodingBindingFixture({ country_code: "ec" }),
    );

    act(() => {
      LocationReadScope.revoke(DATASET_ID);
    });
    act(() => {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID);
    });

    await waitFor(() => {
      expect(result.current.binding?.countryCode).toBe("ec");
    });
    expect(new Set(shownCountries)).toEqual(new Set(["ec"]));
  });

  it("does not ask again for a dataset the server refused", async () => {
    const { result } = await _renderLoadedBinding();
    harness.getDatasetByIdMock.mockResolvedValue(undefined);
    const readCount = harness.getDatasetByIdMock.mock.calls.length;

    await act(async () => {
      await harness.queryClient.refetchQueries({ queryKey: _getQueryKey() });
    });
    await waitFor(() => {
      expect(result.current).toEqual({ binding: undefined, isLoading: false });
    });

    expect(harness.getDatasetByIdMock).toHaveBeenCalledTimes(readCount + 1);
    expect(harness.queryClient.isFetching()).toBe(0);
  });

  it("ignores the read a reconnect replaced, even if it answers last", async () => {
    const beforeReconnect = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock
      .mockReturnValueOnce(beforeReconnect.promise)
      .mockResolvedValueOnce(
        createGeocodingBindingFixture({ country_code: "ec" }),
      );
    const { result, shownCountries } = _renderBinding();
    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalledTimes(1);
    });

    act(() => {
      LocationReadScope.onReconnect();
    });
    await waitFor(() => {
      expect(result.current.binding?.countryCode).toBe("ec");
    });
    await act(async () => {
      beforeReconnect.resolve(createGeocodingBindingFixture());
      await beforeReconnect.promise;
    });

    expect(result.current.binding?.countryCode).toBe("ec");
    expect(new Set(shownCountries)).toEqual(new Set(["ec"]));
  });
});
