import { beforeEach, vi } from "vitest";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { mockDuckDb } from "@/clients/maps/MapSnapshot/compileMapSnapshot/__tests__/compileMapSnapshot.testHelpers";
import { createMapPublicationFixture } from "./mapPublication.fixtures";
import type { PublishMap } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { getLocatedDatasetsFromLayers } from "@/views/GisApp/layers/locatedDatasets/getLocatedDatasetsFromLayers/getLocatedDatasetsFromLayers";

/** Helper to get publication blockers in tests. */
export function getPublicationBlockers(
  options: Readonly<{
    maps: readonly PublishMap[];
    settings: PublishSettings.T;
  }>,
): ReturnType<typeof planPublishDatasets>["blockers"] {
  return planPublishDatasets({
    ...options,
    datasets: [],
    charts: [],
    pageFilterColumns: [],
  }).blockers;
}

const fixtureMocks0 = vi.hoisted(() => {
  return {
    getMapByIdMock: vi.fn(),
    getDatasetsMock: vi.fn(),
    getDatasetColumnsMock: vi.fn(),
    getConceptAttributesMock: vi.fn(),
    getMappingsMock: vi.fn(),
    getVirtualDatasetsMock: vi.fn(),
    getLocatedDatasetsMock: vi.fn<typeof getLocatedDatasetsFromLayers>(),
    runQueryMock: vi.fn(),
  };
});

/** Test fixture export. */
export const {
  getMapByIdMock,
  getDatasetsMock,
  getDatasetColumnsMock,
  getConceptAttributesMock,
  getMappingsMock,
  getVirtualDatasetsMock,
  getLocatedDatasetsMock,
  runQueryMock,
} = fixtureMocks0;

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      getById: fixtureMocks0.getMapByIdMock,
      getJitterSalt: vi.fn().mockResolvedValue("map-salt"),
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAll: fixtureMocks0.getDatasetsMock } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: { getAll: fixtureMocks0.getDatasetColumnsMock },
  };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: { getAll: fixtureMocks0.getVirtualDatasetsMock },
  };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: { getAll: fixtureMocks0.getConceptAttributesMock },
  };
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return {
    DatasetColumnMappingClient: { getAll: fixtureMocks0.getMappingsMock },
  };
});
vi.mock(
  "@/views/GisApp/layers/locatedDatasets/getLocatedDatasetsFromLayers/getLocatedDatasetsFromLayers",
  () => {
    return {
      getLocatedDatasetsFromLayers: fixtureMocks0.getLocatedDatasetsMock,
    };
  },
);
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { ensureSpatial: vi.fn().mockResolvedValue(true) } };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: fixtureMocks0.runQueryMock } };
});

/** Fixture value for fixture. */
export const fixture = createMapPublicationFixture();
/** Destructured test fixtures (dashboard, map, dataset, datasetColumns). */
export const { dashboard, map, dataset, datasetColumns } = fixture;
/** Fixture value for dynamic map. */
export const dynamicMap: typeof map = {
  ...map,
  config: {
    ...map.config,
    layers: [
      {
        ...fixture.layer,
        source: {
          ...fixture.layer.source,
          nestedSubquery: {
            type: "subquery",
            id: "dynamic",
            sql: "SELECT * FROM query_table(table_name)",
            alias: "clinics",
          },
        },
      },
    ],
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  getMapByIdMock.mockResolvedValue(map);
  getDatasetsMock.mockResolvedValue([dataset]);
  getDatasetColumnsMock.mockResolvedValue(datasetColumns);
  getConceptAttributesMock.mockResolvedValue([]);
  getMappingsMock.mockResolvedValue([]);
  getVirtualDatasetsMock.mockResolvedValue([]);
  getLocatedDatasetsMock.mockResolvedValue({
    bindings: [],
    locatedDatasets: new Map(),
    assertSourcesCurrent: vi.fn(),
  });
  mockDuckDb(runQueryMock, { rows: [{ lat: 40, lon: -73, notes: "Open" }] });
});
