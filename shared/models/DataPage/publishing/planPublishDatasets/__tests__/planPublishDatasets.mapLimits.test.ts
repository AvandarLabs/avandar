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

const POPULATION_MAP = {
  ...makePublishMap({ columnNames: ["fips"], datasetRef: POPULATION_REF }),
  reads: [
    {
      ...POPULATION_REF,
      columnNames: ["fips"],
      availableColumns: POPULATION.availableColumns,
    },
  ],
};

describe("planPublishDatasets, maps", () => {
  it("blocks a map-only custom selection with missing_columns and plans no dataset file", () => {
    const plan = makeDatasetPlan({
      slices: {
        [POPULATION.id]: makeCustomSlice({ columns: ["fips", "missing"] }),
      },
      maps: [POPULATION_MAP],
    });

    expect(plan.blockers).toEqual([
      {
        kind: "missing_columns",
        ...POPULATION_REF,
        columnNames: ["missing"],
      },
    ]);
    expect(
      plan.datasets.map(({ datasetId }) => {
        return datasetId;
      }),
    ).toEqual([CASES.id]);
  });

  it("reports one missing_columns blocker when two maps share a map-only custom selection", () => {
    const plan = makeDatasetPlan({
      slices: {
        [POPULATION.id]: makeCustomSlice({ columns: ["fips", "missing"] }),
      },
      maps: [POPULATION_MAP, { ...POPULATION_MAP, name: "Another map" }],
    });

    expect(plan.blockers).toEqual([
      {
        kind: "missing_columns",
        ...POPULATION_REF,
        columnNames: ["missing"],
      },
    ]);
  });

  it("reports one missing_columns blocker when a chart and map share a custom selection", () => {
    const plan = makeDatasetPlan({
      slice: makeCustomSlice({ columns: ["county", "missing"] }),
      maps: [
        {
          ...makePublishMap({ columnNames: ["county"] }),
          reads: [
            {
              ...CASES_REF,
              columnNames: ["county"],
              availableColumns: CASES.availableColumns,
            },
          ],
        },
      ],
    });

    expect(plan.blockers).toEqual([
      {
        kind: "missing_columns",
        ...CASES_REF,
        columnNames: ["missing"],
      },
    ]);
  });

  it("publishes a map-only dataset with every chosen column available", () => {
    const plan = makeDatasetPlan({
      slices: { [POPULATION.id]: makeCustomSlice({ columns: ["fips"] }) },
      maps: [POPULATION_MAP],
    });

    expect(plan.blockers).toEqual([]);
    expect(
      plan.datasets.map(({ datasetId }) => {
        return datasetId;
      }),
    ).toEqual([CASES.id]);
  });

  it("reports no blockers for a map-only custom selection when no maps are published", () => {
    const plan = makeDatasetPlan({
      slices: {
        [POPULATION.id]: makeCustomSlice({ columns: ["fips", "missing"] }),
      },
      maps: [],
    });

    expect(plan.blockers).toEqual([]);
  });

  it.each([
    {
      slice: makeCustomSlice({ columns: [] }),
      blocker: { kind: "no_columns_selected", ...POPULATION_REF },
    },
    {
      slice: makeCustomSlice({
        columns: ["fips"],
        rowFilters: [{ kind: "enum", columnName: "fips", values: [] }],
      }),
      blocker: {
        kind: "incomplete_row_filter",
        ...POPULATION_REF,
        columnName: "fips",
      },
    },
  ])(
    "blocks a map-only custom selection with $blocker.kind",
    ({ slice, blocker }) => {
      const plan = makeDatasetPlan({
        slices: { [POPULATION.id]: slice },
        maps: [POPULATION_MAP],
      });

      expect(plan.blockers).toContainEqual(blocker);
    },
  );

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

  it("blocks a map-only dataset with map_shows_held_back_data and plans no dataset file", () => {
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
