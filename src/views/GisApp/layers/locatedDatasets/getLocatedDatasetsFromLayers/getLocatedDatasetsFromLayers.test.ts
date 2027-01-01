import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LOCATED_WORKSPACE_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  catchRejection,
  createCatalogReadsTestHarness,
  createDeferred,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import { getLocatedDatasetsFromLayers } from "@/views/GisApp/layers/locatedDatasets/getLocatedDatasetsFromLayers/getLocatedDatasetsFromLayers";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
  // Runs the real authorization with the harness's membership and dataset
  // access answers in place of a signed-in Supabase session.
  const { authorizeDatasetRead } = LocationReadScope;
  vi.spyOn(LocationReadScope, "authorizeDatasetRead").mockImplementation(
    (options) => {
      return authorizeDatasetRead({
        ...options,
        assertMembershipFn: harness.assertMembershipMock,
        assertRelationsFn: harness.assertRelationsMock,
      });
    },
  );
});

afterEach(async () => {
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

/** Two layers of different datasets, with their ids in reading order. */
function _createTwoSources(): {
  layers: MapLayer.T[];
  firstId: Dataset.Id;
  secondId: Dataset.Id;
} {
  const layers = [createQueryableLayer(), createQueryableLayer()];
  const [firstId, secondId] =
    LocatedDatasets.getSourceDatasetIdsFromLayers(layers);
  return { layers, firstId: firstId!, secondId: secondId! };
}

function _saveLocationSettings(
  settings: readonly DatasetGeocodingBinding.T[],
): void {
  harness.getBindingMock.mockImplementation(
    async ({ datasetId }: { datasetId: Dataset.Id }) => {
      return settings.find((binding) => {
        return binding.datasetId === datasetId;
      });
    },
  );
}

function _readLocatedDatasets(layers: readonly MapLayer.T[]) {
  return getLocatedDatasetsFromLayers({
    layers,
    workspaceId: LOCATED_WORKSPACE_ID,
  });
}

describe("getLocatedDatasetsFromLayers", () => {
  it("maps located datasets and leaves out a dataset with no settings", async () => {
    const { layers, firstId } = _createTwoSources();
    const matchColumnId = uuid<DatasetColumn.Id>();
    const settings = makeLocationSettingsForTest({
      datasetId: firstId,
      matchColumnId,
    });
    _saveLocationSettings([settings]);

    const { locatedDatasets, bindings } = await _readLocatedDatasets(layers);

    expect(bindings).toEqual([settings]);

    expect(Array.from(locatedDatasets.entries())).toEqual([
      [firstId, matchColumnId],
    ]);
  });

  it("authorizes each dataset once in the given workspace", async () => {
    const { layers, firstId, secondId } = _createTwoSources();
    _saveLocationSettings([]);

    await _readLocatedDatasets([...layers, ...layers]);

    expect(harness.assertRelationsMock.mock.calls).toEqual([
      [{ workspaceId: LOCATED_WORKSPACE_ID, referencedDatasetIds: [firstId] }],
      [{ workspaceId: LOCATED_WORKSPACE_ID, referencedDatasetIds: [secondId] }],
    ]);
  });

  it("ignores seeded settings that no authorized read verified", async () => {
    const { layers, firstId } = _createTwoSources();
    _saveLocationSettings([]);
    harness.queryClient.setQueryData(
      DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId: firstId,
      }),
      makeLocationSettingsForTest({ datasetId: firstId }),
    );

    const { locatedDatasets } = await _readLocatedDatasets(layers);

    expect(locatedDatasets.size).toBe(0);
  });

  it("rejects when the first dataset is revoked while the second is being read", async () => {
    const { layers, firstId, secondId } = _createTwoSources();
    const secondRead = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockImplementation(
      ({ datasetId }: { datasetId: Dataset.Id }) => {
        return datasetId === secondId
          ? secondRead.promise
          : Promise.resolve(makeLocationSettingsForTest({ datasetId }));
      },
    );
    const firstKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: firstId,
    });
    const rejection = catchRejection(_readLocatedDatasets(layers));
    await vi.waitFor(() => {
      expect(harness.queryClient.getQueryData(firstKey)).toBeDefined();
      expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
    });

    LocationReadScope.revoke(firstId);
    secondRead.resolve(makeLocationSettingsForTest({ datasetId: secondId }));

    expect(await rejection).toBeInstanceOf(LocationReadScopeError);
  });

  it("rejects when the first dataset's settings change while the second is being read", async () => {
    const { layers, firstId, secondId } = _createTwoSources();
    const secondRead = createDeferred<undefined>();
    harness.getBindingMock.mockImplementation(
      ({ datasetId }: { datasetId: Dataset.Id }) => {
        return datasetId === secondId
          ? secondRead.promise
          : Promise.resolve(makeLocationSettingsForTest({ datasetId }));
      },
    );
    const queryKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: firstId,
    });
    const rejection = catchRejection(_readLocatedDatasets(layers));
    await vi.waitFor(() => {
      expect(harness.queryClient.getQueryData(queryKey)).toBeDefined();
      expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
    });

    await harness.queryClient.invalidateQueries({ queryKey });
    secondRead.resolve(undefined);

    expect(await rejection).toBeInstanceOf(LocationSnapshotObsoleteError);
  });

  it("rejects when the workspace cannot read one of the datasets", async () => {
    const { layers, secondId } = _createTwoSources();
    const denial = new WorkspaceRelationsDeniedError({
      workspaceId: LOCATED_WORKSPACE_ID,
      deniedDatasetIds: [secondId],
    });
    harness.assertRelationsMock.mockImplementation(
      async ({ referencedDatasetIds }) => {
        if (referencedDatasetIds.includes(secondId)) {
          throw denial;
        }
        return referencedDatasetIds;
      },
    );

    await expect(_readLocatedDatasets(layers)).rejects.toBe(denial);
    expect(harness.getBindingMock).not.toHaveBeenCalledWith({
      datasetId: secondId,
    });
  });

  it("rejects without reading any settings when nobody is signed in", async () => {
    const { layers } = _createTwoSources();
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);

    await expect(_readLocatedDatasets(layers)).rejects.toBeInstanceOf(
      LocationReadScopeError,
    );
    expect(harness.getBindingMock).not.toHaveBeenCalled();
  });

  it("confirms the sources for as long as nothing about them changes", async () => {
    const { layers, firstId } = _createTwoSources();
    _saveLocationSettings([
      makeLocationSettingsForTest({ datasetId: firstId }),
    ]);

    const { assertSourcesCurrent } = await _readLocatedDatasets(layers);

    expect(assertSourcesCurrent).not.toThrow();
  });

  it("reports a dataset whose access is revoked after the read", async () => {
    const { layers, firstId } = _createTwoSources();
    _saveLocationSettings([
      makeLocationSettingsForTest({ datasetId: firstId }),
    ]);
    const { assertSourcesCurrent } = await _readLocatedDatasets(layers);

    LocationReadScope.revoke(firstId);

    expect(assertSourcesCurrent).toThrow(LocationReadScopeError);
  });

  it("reports a dataset with no settings once its settings are invalidated", async () => {
    const { layers, secondId } = _createTwoSources();
    _saveLocationSettings([]);
    const { assertSourcesCurrent } = await _readLocatedDatasets(layers);

    await harness.queryClient.invalidateQueries({
      queryKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId: secondId,
      }),
    });

    expect(assertSourcesCurrent).toThrow(LocationSnapshotObsoleteError);
  });
});
