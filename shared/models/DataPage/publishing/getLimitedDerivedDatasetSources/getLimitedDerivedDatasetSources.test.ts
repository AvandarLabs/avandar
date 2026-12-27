import { describe, expect, it } from "vitest";
import { getLimitedDerivedDatasetSources } from "$/models/DataPage/publishing/getLimitedDerivedDatasetSources/getLimitedDerivedDatasetSources.ts";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.ts";
import type { AvaMap } from "$/models/AvaMap/AvaMap.ts";
import type { PublishDerivedDataset } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types.ts";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

const DERIVED_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const SOURCE_ID = "00000000-0000-4000-8000-000000000002" as Dataset.Id;
const DERIVED: PublishDerivedDataset = {
  datasetId: DERIVED_ID,
  datasetName: "Summary",
  sourceReads: [
    {
      datasetId: SOURCE_ID,
      datasetName: "Records",
      columnNames: ["notes"],
      availableColumns: ["lat", "lon", "notes"],
    },
  ],
};
const SETTINGS: PublishSettings.T = {
  version: 1,
  slices: {
    [SOURCE_ID]: { mode: "custom", columns: ["lat", "lon"], rowFilters: [] },
  },
};

describe("derived dataset source choices", () => {
  it("names each limited source once", () => {
    expect(
      getLimitedDerivedDatasetSources({
        derivedDataset: {
          ...DERIVED,
          sourceReads: [...DERIVED.sourceReads, ...DERIVED.sourceReads],
        },
        settings: SETTINGS,
      }),
    ).toEqual([{ datasetId: SOURCE_ID, datasetName: "Records" }]);
  });

  it.each([
    {
      columnNames: ["LAT", "lon"],
      availableColumns: ["lat", "lon"],
      expected: [],
    },
    {
      columnNames: "unknown" as const,
      availableColumns: ["lat", "lon"],
      expected: [{ datasetId: SOURCE_ID, datasetName: "Records" }],
    },
    {
      columnNames: ["lat"],
      availableColumns: undefined,
      expected: [{ datasetId: SOURCE_ID, datasetName: "Records" }],
    },
  ])(
    "reports unknown or hidden source reads as limited and allows covered custom columns: $columnNames",
    ({ columnNames, availableColumns, expected }) => {
      expect(
        getLimitedDerivedDatasetSources({
          derivedDataset: {
            ...DERIVED,
            sourceReads: [
              { ...DERIVED.sourceReads[0]!, columnNames, availableColumns },
            ],
          },
          settings: SETTINGS,
        }),
      ).toEqual(expected);
    },
  );

  it("requires a choice for source row filters even when every read column is selected", () => {
    const settings: PublishSettings.T = {
      version: 1,
      slices: {
        [SOURCE_ID]: {
          mode: "custom",
          columns: ["notes"],
          rowFilters: [{ kind: "enum", columnName: "notes", values: ["Open"] }],
        },
      },
    };
    expect(
      getLimitedDerivedDatasetSources({ derivedDataset: DERIVED, settings }),
    ).toEqual([{ datasetId: SOURCE_ID, datasetName: "Records" }]);
  });

  it.each([
    undefined,
    { mode: "queried" as const },
    { mode: "all_columns" as const },
    { mode: "custom" as const, columns: ["notes"], rowFilters: [] },
  ])("uses the derived dataset's own $mode choice", (slice) => {
    const plan = planPublishDatasets({
      settings: {
        ...SETTINGS,
        slices: {
          ...SETTINGS.slices,
          ...(slice ? { [DERIVED_ID]: slice } : {}),
        },
      },
      datasets: [
        { id: DERIVED_ID, name: "Summary", availableColumns: ["notes"] },
      ],
      charts: [],
      maps: [],
      pageFilterColumns: [],
      derivedDatasets: [DERIVED, DERIVED],
    });
    expect(plan.blockers).toEqual(
      slice?.mode === "all_columns" || slice?.mode === "custom"
        ? []
        : [
            {
              kind: "derived_dataset_needs_choice",
              datasetId: DERIVED_ID,
              datasetName: "Summary",
              limitedSources: [
                { datasetId: SOURCE_ID, datasetName: "Records" },
              ],
            },
          ],
    );
  });

  it("blocks with map_shows_held_back_data when a map reads a limited source directly even if the derived dataset uses all_columns", () => {
    const plan = planPublishDatasets({
      settings: {
        ...SETTINGS,
        slices: { ...SETTINGS.slices, [DERIVED_ID]: { mode: "all_columns" } },
      },
      datasets: [],
      charts: [],
      pageFilterColumns: [],
      derivedDatasets: [DERIVED],
      maps: [
        {
          mapId: "00000000-0000-4000-8000-000000000003" as AvaMap.Id,
          name: "Locations",
          reads: [
            { ...DERIVED.sourceReads[0]!, columnNames: ["notes"] },
            {
              datasetId: DERIVED_ID,
              datasetName: "Summary",
              columnNames: ["notes"],
              availableColumns: ["notes"],
            },
          ],
        },
      ],
    });
    expect(plan.blockers).toMatchObject([
      {
        kind: "map_shows_held_back_data",
        datasetId: SOURCE_ID,
        reason: "columns",
        columnNames: ["notes"],
      },
    ]);
  });

  it.each([
    { columns: ["notes"], rowFilters: [], expected: [] },
    {
      columns: ["lat"],
      rowFilters: [],
      expected: [
        {
          kind: "map_shows_held_back_data",
          reason: "columns",
          columnNames: ["notes"],
        },
      ],
    },
    {
      columns: ["notes"],
      rowFilters: [
        { kind: "enum" as const, columnName: "notes", values: ["Open"] },
      ],
      expected: [{ kind: "map_shows_held_back_data", reason: "rows" }],
    },
  ])(
    "applies the derived custom selection directly to its map: $columns",
    ({ columns, rowFilters, expected }) => {
      const plan = planPublishDatasets({
        settings: {
          ...SETTINGS,
          slices: {
            ...SETTINGS.slices,
            [DERIVED_ID]: { mode: "custom", columns, rowFilters },
          },
        },
        datasets: [],
        charts: [],
        pageFilterColumns: [],
        derivedDatasets: [DERIVED],
        maps: [
          {
            mapId: "00000000-0000-4000-8000-000000000003" as AvaMap.Id,
            name: "Locations",
            reads: [
              {
                datasetId: DERIVED_ID,
                datasetName: "Summary",
                columnNames: ["notes"],
                availableColumns: ["lat", "notes"],
              },
            ],
          },
        ],
      });
      expect(plan.blockers).toMatchObject(expected);
    },
  );
});
