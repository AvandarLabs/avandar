import { describe, expect, it } from "vitest";
import {
  CASES,
  POPULATION,
  CASES_REF,
  POPULATION_REF,
  makeCustomSlice,
  makeRowFilter,
  makePublishMap,
  makeDatasetPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/__tests__/planPublishDatasetsTestHelpers.ts";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";

describe("planPublishDatasets, maps", () => {
  it("requires the map's exact non-ASCII column spelling to be chosen", () => {
    const plan = makeDatasetPlan({
      slice: makeCustomSlice({ columns: ["État"] }),
      datasets: [{ ...CASES, availableColumns: ["État", "état"] }],
      charts: [],
      maps: [makePublishMap({ columnNames: ["état"] })],
    });

    expect(plan.blockers).toEqual([
      {
        kind: "map_shows_held_back_data",
        reason: "columns",
        columnNames: ["état"],
        mapName: "Clinics map",
        ...CASES_REF,
      },
    ]);
  });

  it("publishing stops when a map reads a dataset with a row filter", () => {
    expect(
      makeDatasetPlan({
        slice: makeCustomSlice({
          columns: ["county"],
          rowFilters: [makeRowFilter("county")],
        }),
        maps: [makePublishMap({ columnNames: ["county"] })],
      }).blockers,
    ).toEqual([
      {
        kind: "map_shows_held_back_data",
        reason: "rows",
        mapName: "Clinics map",
        ...CASES_REF,
      },
    ]);
  });

  it("publishing stops when a map shows a column that was not chosen", () => {
    expect(
      makeDatasetPlan({
        slice: makeCustomSlice({ columns: ["county"] }),
        maps: [makePublishMap({ columnNames: ["county", "notes"] })],
      }).blockers,
    ).toEqual([
      {
        kind: "map_shows_held_back_data",
        reason: "columns",
        columnNames: ["notes"],
        mapName: "Clinics map",
        ...CASES_REF,
      },
    ]);
  });

  it("publishing stops when nobody can list what a map reads", () => {
    expect(
      makeDatasetPlan({
        slice: makeCustomSlice({ columns: ["county"] }),
        maps: [makePublishMap({ columnNames: "unknown" })],
      }).blockers,
    ).toMatchObject([{ kind: "map_shows_held_back_data", reason: "unknown" }]);
  });

  it("checks a dataset that only a map reads, and plans no file for it", () => {
    const plan = makeDatasetPlan({
      slices: { [POPULATION.id]: makeCustomSlice({ columns: ["fips"] }) },
      maps: [
        makePublishMap({ columnNames: ["pop"], datasetRef: POPULATION_REF }),
      ],
    });

    expect(plan.blockers).toMatchObject([
      { kind: "map_shows_held_back_data", datasetName: "Population" },
    ]);
    expect(
      plan.datasets.map(({ datasetId }) => {
        return datasetId;
      }),
    ).toEqual([CASES.id]);
  });

  it.each<[string, PublishSliceConfig.T | undefined]>([
    ["only chosen columns", makeCustomSlice({ columns: ["County", "cases"] })],
    ["a dataset with nothing chosen", undefined],
    ["a dataset published whole", { mode: "all_columns" }],
  ])("a map that reads %s is published", (_name, slice) => {
    expect(
      makeDatasetPlan({
        slice,
        maps: [makePublishMap({ columnNames: ["county", "cases"] })],
      }).blockers,
    ).toEqual([]);
  });
});
