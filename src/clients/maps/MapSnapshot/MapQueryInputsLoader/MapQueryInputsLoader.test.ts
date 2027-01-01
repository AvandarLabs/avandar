import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";
import { MapQueryInputsLoader } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { IncompleteLocationSourcesError } from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { MapQueryInputs } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";
import type { LocatedDatasetsRead } from "@/views/GisApp/layers/locatedDatasets/getLocatedDatasetsFromLayers/getLocatedDatasetsFromLayers";

const {
  getDatasetsMock,
  getDatasetColumnsMock,
  getConceptAttributesMock,
  getVirtualDatasetsMock,
  getLocatedDatasetsMock,
} = vi.hoisted(() => {
  return {
    getLocatedDatasetsMock: vi.fn(),
    getDatasetsMock: vi.fn(),
    getDatasetColumnsMock: vi.fn(),
    getConceptAttributesMock: vi.fn(),
    getVirtualDatasetsMock: vi.fn(),
  };
});

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return { AvaMapClient: { getById: vi.fn() } };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAll: getDatasetsMock } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: getDatasetColumnsMock } };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: { getAll: getVirtualDatasetsMock } };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return { ConceptAttributeClient: { getAll: getConceptAttributesMock } };
});

vi.mock(
  "@/views/GisApp/layers/locatedDatasets/getLocatedDatasetsFromLayers/getLocatedDatasetsFromLayers",
  () => {
    return { getLocatedDatasetsFromLayers: getLocatedDatasetsMock };
  },
);

/** The located datasets of a map, with a check the test controls. */
function _makeLocatedRead(
  options: Readonly<{
    locatedDatasets?: ReadonlyArray<readonly [Dataset.Id, DatasetColumn.Id]>;
    assertSourcesCurrent?: () => void;
  }> = {},
): LocatedDatasetsRead {
  return {
    locatedDatasets: new Map(options.locatedDatasets),
    assertSourcesCurrent: options.assertSourcesCurrent ?? vi.fn(),
  };
}

describe("MapQueryInputsLoader", () => {
  const fixture = createMapPublicationFixture();
  const concept = createConceptPublicationFixture(fixture);

  beforeEach(() => {
    vi.clearAllMocks();
    getDatasetsMock.mockResolvedValue([fixture.dataset]);
    getDatasetColumnsMock.mockResolvedValue(fixture.datasetColumns);
    getConceptAttributesMock.mockResolvedValue(concept.conceptAttributes);
    getVirtualDatasetsMock.mockResolvedValue([
      { datasetId: fixture.dataset.id, isPlaces: true, rawSql: "SELECT 1" },
      { datasetId: "another", isPlaces: false, rawSql: "SELECT 2" },
    ]);
    getLocatedDatasetsMock.mockResolvedValue(_makeLocatedRead());
  });

  it("provides current source columns and metadata for publication queries", async () => {
    const inputs = await MapQueryInputsLoader.loadMapQueryInputs(fixture.map);

    expect(inputs.datasets).toEqual([fixture.dataset]);
    expect(inputs.datasetColumns).toEqual(fixture.datasetColumns);
    expect(inputs.conceptAttributes).toEqual(concept.conceptAttributes);
    expect(inputs.placesDatasetIds).toEqual(new Set([fixture.dataset.id]));
    expect(inputs.virtualSqlByDatasetId).toEqual(
      new Map([
        [fixture.dataset.id, "SELECT 1"],
        ["another", "SELECT 2"],
      ]),
    );
    expect(
      inputs.config.layers[0]!.source.sourceColumns?.map((column) => {
        return column.baseColumn.name;
      }),
    ).toEqual(["lat", "lon", "notes"]);
    expect(fixture.map.config.layers[0]!.source.sourceColumns).toBeUndefined();
  });

  it("scopes every metadata read to the map workspace", async () => {
    await MapQueryInputsLoader.loadMapQueryInputs(fixture.map);

    const workspaceFilter = {
      where: { workspace_id: { eq: fixture.map.workspaceId } },
    };
    expect(getDatasetsMock).toHaveBeenCalledWith(workspaceFilter);
    expect(getDatasetColumnsMock).toHaveBeenCalledWith(workspaceFilter);
    expect(getConceptAttributesMock).toHaveBeenCalledWith(workspaceFilter);
    expect(getVirtualDatasetsMock).toHaveBeenCalledExactlyOnceWith(
      workspaceFilter,
    );
  });

  describe("location settings", () => {
    const { dataset, datasetColumns, map } = fixture;
    // The third column plays the dataset's `location_match` column.
    const matchColumn = datasetColumns[2]!;
    const locatedDatasets = [[dataset.id, matchColumn.id]] as const;
    const inputs: MapQueryInputs = MapQueryInputsLoader.hydrateMapQueryInputs({
      avaMap: map,
      metadata: {
        datasets: [dataset],
        datasetColumns,
        conceptAttributes: concept.conceptAttributes,
        placesDatasetIds: new Set([dataset.id]),
        virtualSqlByDatasetId: new Map([[dataset.id, "SELECT 1"]]),
      },
    });

    it("loads a located map spreading its points and querying how addresses matched", async () => {
      getLocatedDatasetsMock.mockResolvedValue(
        _makeLocatedRead({ locatedDatasets }),
      );

      const loaded = await MapQueryInputsLoader.loadMapQueryInputs(map);

      expect(getLocatedDatasetsMock).toHaveBeenCalledExactlyOnceWith({
        layers: [expect.objectContaining({ id: fixture.layer.id })],
        workspaceId: map.workspaceId,
      });
      const [layer] = loaded.config.layers;
      expect(layer!.spreadsStackedPoints).toBe(true);
      expect(
        layer!.source.queryColumns.map(({ baseColumn }) => {
          return baseColumn.id;
        }),
      ).toContain(matchColumn.id);
      expect(map.config.layers[0]!.spreadsStackedPoints).toBeUndefined();
    });

    it("keeps every other input exactly as it was hydrated", async () => {
      getLocatedDatasetsMock.mockResolvedValue(
        _makeLocatedRead({ locatedDatasets }),
      );

      const { config, assertLocationSourcesCurrent, ...metadata } =
        await MapQueryInputsLoader.resolveLocatedMapQueryInputs({
          avaMap: map,
          inputs,
        });

      const { config: hydratedConfig, ...hydratedMetadata } = inputs;
      expect(metadata).toEqual(hydratedMetadata);
      expect({ ...config, layers: [] }).toEqual({
        ...hydratedConfig,
        layers: [],
      });
      expect(assertLocationSourcesCurrent).not.toThrow();
    });

    it("keeps the check that tells a caller the settings have changed since", async () => {
      const changed = new Error("The location settings changed");
      const assertSourcesCurrent = vi.fn();
      getLocatedDatasetsMock.mockResolvedValue(
        _makeLocatedRead({ assertSourcesCurrent }),
      );

      const resolved = await MapQueryInputsLoader.resolveLocatedMapQueryInputs({
        avaMap: map,
        inputs,
      });

      expect(resolved.assertLocationSourcesCurrent).not.toThrow();
      assertSourcesCurrent.mockImplementation(() => {
        throw changed;
      });
      expect(resolved.assertLocationSourcesCurrent).toThrow(changed);
    });

    it("reports incomplete locations when location settings cannot be read", async () => {
      const cause = new LocationReadScopeError("dataset-epoch-mismatch");
      getLocatedDatasetsMock.mockRejectedValue(cause);

      const load = MapQueryInputsLoader.loadMapQueryInputs(map);

      await expect(load).rejects.toBeInstanceOf(IncompleteLocationSourcesError);
      await expect(load).rejects.toMatchObject({ cause });
    });

    it("refuses a match column that the workspace metadata does not list", async () => {
      getLocatedDatasetsMock.mockResolvedValue(
        _makeLocatedRead({ locatedDatasets }),
      );

      await expect(
        MapQueryInputsLoader.resolveLocatedMapQueryInputs({
          avaMap: map,
          inputs: { ...inputs, datasetColumns: datasetColumns.slice(0, 2) },
        }),
      ).rejects.toBeInstanceOf(IncompleteLocationSourcesError);
    });

    it("leaves a dataset the publisher cannot see to the publication checks", async () => {
      await expect(
        MapQueryInputsLoader.resolveLocatedMapQueryInputs({
          avaMap: map,
          inputs: { ...inputs, datasets: [] },
        }),
      ).resolves.toMatchObject({ config: inputs.config });
      expect(getLocatedDatasetsMock).toHaveBeenCalledExactlyOnceWith({
        layers: [],
        workspaceId: map.workspaceId,
      });
    });
  });
});
