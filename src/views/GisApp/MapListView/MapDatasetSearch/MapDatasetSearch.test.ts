/** Tests search-parameter validation for preselecting a dataset in Maps. */
import { describe, expect, it } from "vitest";
import { MapDatasetSearch } from "@/views/GisApp/MapListView/MapDatasetSearch/MapDatasetSearch";

const D1 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

describe("MapDatasetSearch", () => {
  it("keeps a valid UUID datasetId", () => {
    expect(MapDatasetSearch.parse({ datasetId: D1 })).toEqual({
      datasetId: D1,
    });
  });

  it("drops invalid, empty, and non-scalar datasetId values", () => {
    expect(MapDatasetSearch.parse({})).toEqual({ datasetId: undefined });
    const invalidInputs = ["bad", "", [D1], 42, null];
    invalidInputs.forEach((datasetId) => {
      expect(MapDatasetSearch.parse({ datasetId }).datasetId).toBeUndefined();
    });
  });
});
