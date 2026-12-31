import { describe, expect, it } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

const DATASET_ID = "a1b2c3d4-e5f6-4711-8abc-def012345678" as Dataset.Id;
const CUSTOM = {
  mode: "custom" as const,
  columns: ["County Name", "cases_2024"],
  rowFilters: [
    {
      id: "f1",
      kind: "enum" as const,
      columnName: "County Name",
      values: ["Alpine"],
    },
  ],
};

describe("PublishSettings.fromJson", () => {
  it("returns stored settings with dataset ids and column names unchanged", () => {
    const stored = {
      version: 1,
      slices: { [DATASET_ID]: CUSTOM },
      futureField: { enabled: true },
    };
    expect(
      PublishSettings.fromJson(JSON.parse(JSON.stringify(stored))),
    ).toEqual({
      status: "ready",
      settings: stored,
    });
  });

  it("keeps fields this version does not know", () => {
    const stored = { version: 1, slices: {}, caseTypes: { a: ["name"] } };
    expect(PublishSettings.fromJson(stored)).toEqual({
      status: "ready",
      settings: stored,
    });
  });

  it("reports settings from a newer version", () => {
    expect(PublishSettings.fromJson({ version: 2, slices: {} })).toEqual({
      status: "unreadable",
      reason: "newer_version",
    });
  });

  it.each([
    ["no version", { slices: {} }],
    [
      "an uppercase dataset UUID",
      { version: 1, slices: { [DATASET_ID.toUpperCase()]: CUSTOM } },
    ],
    [
      "a mixed-case dataset UUID",
      {
        version: 1,
        slices: { "A1b2c3d4-e5f6-4711-8abc-def012345678": CUSTOM },
      },
    ],
    [
      "both case spellings of one dataset UUID",
      {
        version: 1,
        slices: { [DATASET_ID]: CUSTOM, [DATASET_ID.toUpperCase()]: CUSTOM },
      },
    ],
    [
      "an unknown choice",
      { version: 1, slices: { [DATASET_ID]: { mode: "some" } } },
    ],
    [
      "a row filter without a column",
      {
        version: 1,
        slices: {
          [DATASET_ID]: {
            mode: "custom",
            columns: ["a"],
            rowFilters: [{ kind: "enum", values: ["x"] }],
          },
        },
      },
    ],
    [
      "a dataset key that is not an id",
      { version: 1, slices: { a1b2: { mode: "queried" } } },
    ],
    ["null", null],
  ])("reports %s as invalid", (_name, stored) => {
    expect(PublishSettings.fromJson(stored)).toEqual({
      status: "unreadable",
      reason: "invalid",
    });
  });
});

describe("PublishSettings.withSlice", () => {
  it("changes one dataset and leaves the others and unknown fields alone", () => {
    const other = "b1b2c3d4-e5f6-4711-8abc-def012345678" as Dataset.Id;
    const settings = {
      version: 1 as const,
      slices: { [other]: CUSTOM },
      extra: true,
    };
    expect(
      PublishSettings.withSlice({
        settings,
        datasetId: DATASET_ID,
        slice: { mode: "queried" },
      }),
    ).toEqual({
      version: 1,
      slices: { [other]: CUSTOM, [DATASET_ID]: { mode: "queried" } },
      extra: true,
    });
  });
});

describe("PublishSettings.hasLimits", () => {
  it.each([
    { name: "chosen columns", slice: CUSTOM, expected: true },
    {
      name: "the whole dataset",
      slice: { mode: "all_columns" as const },
      expected: false,
    },
    {
      name: "the default",
      slice: { mode: "queried" as const },
      expected: false,
    },
  ])("returns $expected for $name", ({ expected, slice }) => {
    expect(
      PublishSettings.hasLimits({
        version: 1,
        slices: { [DATASET_ID]: slice },
      }),
    ).toBe(expected);
  });
});
