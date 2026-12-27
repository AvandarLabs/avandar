import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";
import { MapQueryInputsLoader } from "@/clients/maps/MapSnapshot/MapQueryInputsLoader/MapQueryInputsLoader";

const {
  getDatasetsMock,
  getDatasetColumnsMock,
  getConceptAttributesMock,
  getVirtualDatasetsMock,
} = vi.hoisted(() => {
  return {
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
});
