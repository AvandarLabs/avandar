/**
 * Tests for which settings `useLocatedDatasets` counts: only those that an
 * authorized read of the map's own workspace has verified.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { makeLocationSettingsForTest } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  createDeferred,
  makeCatalogTestDataset,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { act, cleanup, waitFor } from "@/test-utils";
import {
  createLocatedSource,
  flushReads,
  getSourceId,
  makeSettings,
  makeSettingsQuery,
  renderLocatedDatasets,
  saveLocationSettings,
} from "@/views/GisApp/layers/locatedDatasets/useLocatedDatasets/__tests__/useLocatedDatasets.fixtures";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
});

afterEach(async () => {
  cleanup();
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

function _signOut(): void {
  LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
}

describe("useLocatedDatasets verified settings", () => {
  it("maps verified settings and leaves out a dataset with none", async () => {
    const located = createLocatedSource();
    const unboundLayer = createQueryableLayer();
    saveLocationSettings({ harness, sources: [located] });

    const { result } = renderLocatedDatasets({
      harness,
      layers: [located.layer, unboundLayer],
    });

    await waitFor(() => {
      expect(Array.from(result.current.entries())).toEqual([
        [getSourceId(located.layer), located.matchColumnId],
      ]);
    });
    await flushReads();
    expect(result.current.has(getSourceId(unboundLayer))).toBe(false);
  });

  it("returns the same map across renders while the settings are unchanged", async () => {
    const source = createLocatedSource();
    const { layer } = source;
    saveLocationSettings({ harness, sources: [source] });
    const { result, rerender } = renderLocatedDatasets({
      harness,
      layers: [layer],
    });
    await waitFor(() => {
      expect(result.current.size).toBe(1);
    });
    const firstResult = result.current;

    rerender({ layers: [layer] });

    expect(result.current).toBe(firstResult);
  });

  it("finds nothing for a layer with no dataset", () => {
    const { result } = renderLocatedDatasets({
      harness,
      layers: [MapLayer.makeEmpty("Cases")],
    });

    expect(result.current.size).toBe(0);
  });

  it("finds nothing in seeded settings that no authorized read verified", async () => {
    const source = createLocatedSource();
    const pendingRead = createDeferred<undefined>();
    harness.getBindingMock.mockReturnValue(pendingRead.promise);
    harness.queryClient.setQueryData(
      DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId: getSourceId(source.layer),
      }),
      makeSettings(source),
    );

    const { result } = renderLocatedDatasets({
      harness,
      layers: [source.layer],
    });

    expect(result.current.size).toBe(0);
    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalled();
    });
    expect(result.current.size).toBe(0);
    pendingRead.resolve(undefined);
    await flushReads();
    expect(result.current.size).toBe(0);
  });

  it("leaves out a located dataset that belongs to another workspace", async () => {
    const otherWorkspaceId = uuid<Workspace.Id>();
    const { layer } = createLocatedSource();
    const datasetId = getSourceId(layer);
    harness.getDatasetByIdMock.mockResolvedValue(
      makeCatalogTestDataset({ id: datasetId, workspaceId: otherWorkspaceId }),
    );
    harness.getBindingMock.mockResolvedValue(
      makeLocationSettingsForTest({ datasetId, workspaceId: otherWorkspaceId }),
    );

    const { result } = renderLocatedDatasets({ harness, layers: [layer] });

    await waitFor(() => {
      expect(harness.getBindingMock).toHaveBeenCalled();
    });
    await flushReads();
    expect(result.current.size).toBe(0);
  });

  it("finds a dataset whose first settings are saved while the map is open", async () => {
    const source = createLocatedSource();
    const datasetId = getSourceId(source.layer);
    saveLocationSettings({ harness, sources: [] });
    const { result } = renderLocatedDatasets({
      harness,
      layers: [source.layer],
    });
    await waitFor(() => {
      expect(
        harness.queryClient.getQueryData(
          DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({ datasetId }),
        ),
      ).toBeNull();
    });
    await flushReads();
    expect(result.current.size).toBe(0);

    saveLocationSettings({ harness, sources: [source] });
    await act(async () => {
      await harness.queryClient.invalidateQueries({
        queryKey: [DatasetGeocodingBindingClient.getClientName()],
      });
    });

    await waitFor(() => {
      expect(result.current.get(datasetId)).toBe(source.matchColumnId);
    });
  });

  it("does not count settings that a failed read still holds", async () => {
    const source = createLocatedSource();
    const { layer } = source;
    const queryKey = ["retained-settings", getSourceId(layer)];
    const queryFn = vi
      .fn<() => Promise<DatasetGeocodingBinding.T | null>>()
      .mockResolvedValueOnce(makeSettings(source))
      .mockRejectedValue(new Error("Location settings could not be read"));
    vi.spyOn(CatalogReads, "getGeocodingBindingQuery").mockReturnValue(
      makeSettingsQuery({
        queryKey,
        queryFn,
        select: (data) => {
          return data;
        },
      }),
    );
    const { result } = renderLocatedDatasets({ harness, layers: [layer] });
    await waitFor(() => {
      expect(result.current.size).toBe(1);
    });

    await act(async () => {
      await harness.queryClient.refetchQueries({ queryKey });
    });
    await flushReads();

    expect(harness.queryClient.getQueryData(queryKey)).toBeDefined();
    expect(result.current.size).toBe(0);
  });

  it.each([
    ["nobody is signed in", _signOut],
    [
      "no session has been observed",
      () => {
        LocationReadScope.resetForTest();
        LocationReadScope.setDependenciesForTest({
          queryClient: harness.queryClient,
        });
      },
    ],
  ])("reads no private settings when %s", async (_condition, leaveSession) => {
    const source = createLocatedSource();
    const { layer } = source;
    saveLocationSettings({ harness, sources: [source] });
    leaveSession();

    const { result } = renderLocatedDatasets({ harness, layers: [layer] });
    await flushReads();

    expect(result.current.size).toBe(0);
    expect(harness.getDatasetByIdMock).not.toHaveBeenCalled();
    expect(harness.getBindingMock).not.toHaveBeenCalled();
  });
});
