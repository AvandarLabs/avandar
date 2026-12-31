/**
 * Number descriptors expose source filters without publishing author choices.
 */
import { describe, expect, it } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors.ts";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";
import type { Json } from "$/types/database.types.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const FIELDS: SourceFields = {
  datasets: { [A]: ["county", "cases"], [B]: ["beds"] },
  caseTypes: {},
};

describe("NumberGadgetDescriptor", () => {
  it("offers all existing source columns for a parsed aggregate", () => {
    const settings = {
      query: { sql: `SELECT sum("cases") AS "total" FROM "${A}"` },
      valueColumn: "total",
    };
    expect(
      GadgetDescriptors.openBlock({
        kind: "number",
        settings,
      })?.getFilterFields(FIELDS),
    ).toEqual([
      { datasetId: A, columnName: "county" },
      { datasetId: A, columnName: "cases" },
    ]);
  });

  it("offers fields from every dataset read", () => {
    const settings = {
      query: {
        sql: `SELECT sum(a."cases") FROM "${A}" a JOIN "${B}" b ON true`,
      },
    };
    expect(
      GadgetDescriptors.openBlock({
        kind: "number",
        settings,
      })?.getFilterFields(FIELDS),
    ).toEqual([
      { datasetId: A, columnName: "county" },
      { datasetId: A, columnName: "cases" },
      { datasetId: B, columnName: "beds" },
    ]);
  });

  it("uses only the value column when SQL cannot be parsed", () => {
    const settings = {
      query: { sql: `SELECT "cases" FROM "${A}" GROUP BY ALL` },
      valueColumn: "cases",
    };
    expect(
      GadgetDescriptors.openBlock({
        kind: "number",
        settings,
      })?.getFilterFields(FIELDS),
    ).toEqual([{ datasetId: A, columnName: "cases" }]);
  });

  it.each([undefined, "deleted"])(
    "offers no fallback fields for value column %j",
    (valueColumn) => {
      const settings = {
        query: { sql: `SELECT "cases" FROM "${A}" GROUP BY ALL` },
        valueColumn,
      };
      expect(
        GadgetDescriptors.openBlock({
          kind: "number",
          settings,
        })?.getFilterFields(FIELDS),
      ).toEqual([]);
    },
  );

  it("offers no fields when source columns are unavailable", () => {
    const settings = { query: { sql: `SELECT * FROM "${A}"` } };
    expect(
      GadgetDescriptors.openBlock({
        kind: "number",
        settings,
      })?.getFilterFields({ datasets: {}, caseTypes: {} }),
    ).toEqual([]);
  });

  it("finds dataset and case sources without map sources", () => {
    const settings = {
      query: { sql: `SELECT * FROM "${A}" JOIN "concept_${B}" c ON true` },
    };
    expect(
      GadgetDescriptors.openBlock({ kind: "number", settings })?.sources,
    ).toEqual({ datasetIds: [A], caseTypeIds: [B], mapIds: [] });
  });

  it("refuses publication when a number reads cases", () => {
    const settings = {
      query: { sql: `SELECT * FROM "${A}" JOIN "concept_${B}" c ON true` },
    };
    expect(
      GadgetDescriptors.openBlock({
        kind: "number",
        settings,
      })?.getPublishNeeds(FIELDS),
    ).toEqual({ type: "refused", reason: "reads_cases" });
  });

  it("publishes the source columns of a parsed number", () => {
    const settings = { query: { sql: `SELECT sum("cases") FROM "${A}"` } };
    expect(
      GadgetDescriptors.openBlock({
        kind: "number",
        settings,
      })?.getPublishNeeds(FIELDS),
    ).toEqual({
      type: "data",
      datasets: [{ datasetId: A, columns: ["cases"] }],
      mapIds: [],
      caseTypes: [],
    });
  });

  it("publishes all columns for SQL it cannot parse", () => {
    const settings = {
      query: { sql: `SELECT "cases" FROM "${A}" GROUP BY ALL` },
    };
    expect(
      GadgetDescriptors.openBlock({
        kind: "number",
        settings,
      })?.getPublishNeeds(FIELDS),
    ).toEqual({
      type: "data",
      datasets: [{ datasetId: A, columns: "all" }],
      mapIds: [],
      caseTypes: [],
    });
  });

  it.each(["before", "after"] as const)(
    "removes author choices while keeping unit position %s",
    (unitPosition) => {
      const settings = {
        query: {
          sql: "SELECT 1",
          question: "Why is Kern so bad?",
          form: { datasetId: A, show: { type: "rows" } },
        },
        valueColumn: "cases",
        unit: "%",
        unitPosition,
      };
      const saved = structuredClone(settings);
      expect(
        GadgetDescriptors.openBlock({
          kind: "number",
          settings,
        })?.toPublished(),
      ).toEqual({ ...settings, query: { sql: "SELECT 1" } });
      expect(settings).toEqual(saved);
    },
  );

  it.each(["", " \n\t"])("is not ready for blank SQL %j", (sql) => {
    expect(
      GadgetDescriptors.openBlock({
        kind: "number",
        settings: { query: { sql } },
      })?.isReady,
    ).toBe(false);
  });

  it("is ready without a selected value column and offers no selection fields", () => {
    const opened = GadgetDescriptors.openBlock({
      kind: "number",
      settings: { query: { sql: " SELECT 1 " } },
    });
    expect(opened?.isReady).toBe(true);
    expect(opened?.selectFields).toEqual([]);
    expect(opened?.toPublished()).toEqual({ query: { sql: " SELECT 1 " } });
  });

  it.each([
    ["outer setting", { query: { sql: "SELECT 1" }, future: true }],
    ["query property", { query: { sql: "SELECT 1", future: true } }],
    [
      "question form",
      {
        query: {
          sql: "SELECT 1",
          form: { datasetId: A, show: { type: "rows" }, future: true },
        },
      },
    ],
    ["unit position", { query: { sql: "SELECT 1" }, unitPosition: "above" }],
    ["SQL", { query: { sql: 1 } }],
    ["value column", { query: { sql: "SELECT 1" }, valueColumn: 1 }],
  ] satisfies Array<[string, Json]>)(
    "locks settings with an invalid %s",
    (_name, settings) => {
      expect(
        GadgetDescriptors.openBlock({ kind: "number", settings }),
      ).toBeUndefined();
    },
  );
});
