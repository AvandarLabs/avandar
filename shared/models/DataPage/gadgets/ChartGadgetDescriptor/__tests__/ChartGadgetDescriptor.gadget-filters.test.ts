/**
 * Chart descriptors keep stored settings, filter choices and publication safe.
 */
import { describe, expect, it } from "vitest";
import { makeChartSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/__tests__/makeChartSettings.testUtils.ts";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors.ts";
import { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute.ts";
import type { Json } from "$/types/database.types.ts";

const A = "11111111-1111-4111-8111-111111111111";
describe("ChartGadgetDescriptor", () => {
  it("clears a registry stamped for different SQL when publishing", () => {
    const patient = "Zelda Quimby";
    const oldSql = `SELECT obsolete_county FROM old_table WHERE patient = '${patient}'`;
    const settings = {
      query: {
        sql: "SELECT district FROM current_table",
      },
      columns: {
        keyedBy: "columnId" as const,
        vizConfig: { vizType: "table" },
        registry: {
          version: 1,
          scopeKey: "chart",
          sqlKey: oldSql,
          columns: [
            { id: "one", name: "obsolete_county", dataType: "varchar" },
          ],
        },
      },
    };
    const published = GadgetDescriptors.openBlock({
      kind: "chart",
      settings,
    })?.toPublished();
    const serialized = JSON.stringify(published);
    expect(serialized).not.toContain(patient);
    expect(serialized).not.toContain(oldSql);
    expect(serialized).not.toContain("obsolete_county");
    expect(published).toMatchObject({
      query: { sql: settings.query.sql },
      columns: { registry: { sqlKey: "", columns: [] } },
    });
  });

  it("retains a registry matching normalized current SQL when publishing", () => {
    const settings = {
      query: { sql: "  SELECT one;  " },
      columns: {
        keyedBy: "columnId" as const,
        vizConfig: { vizType: "table" },
        registry: {
          version: 1,
          scopeKey: "chart",
          sqlKey: "SELECT one",
          columns: [{ id: "one", name: "one", dataType: "varchar" }],
        },
      },
    };
    expect(
      GadgetDescriptors.openBlock({ kind: "chart", settings })?.toPublished(),
    ).toEqual(settings);
  });

  it.each(ConceptAttribute.BUCKET_GRAINS)(
    "preserves valid optional column metadata for %s buckets",
    (bucketGrain) => {
      const settings = {
        query: { sql: "SELECT 1" },
        columns: {
          keyedBy: "columnId",
          vizConfig: { vizType: "table" },
          registry: {
            version: 1,
            scopeKey: "chart",
            sqlKey: "SELECT 1",
            columns: [
              {
                id: "one",
                name: "one",
                dataType: "varchar",
                isArray: true,
                bucketGrain,
                expressionKey: "one",
                sqlExpressionKey: "list(one)",
                extra: { kept: true },
              },
            ],
          },
        },
      };
      expect(
        GadgetDescriptors.openBlock({ kind: "chart", settings })?.toPublished(),
      ).toEqual(settings);
    },
  );

  it.each([
    ["isArray", "true"],
    ["bucketGrain", "hour"],
    ["expressionKey", 1],
    ["sqlExpressionKey", false],
  ] satisfies Array<[string, Json]>)(
    "locks malformed optional column metadata %s",
    (key, value) => {
      const settings = {
        query: { sql: "SELECT 1" },
        columns: {
          keyedBy: "columnId",
          vizConfig: { vizType: "table" },
          registry: {
            version: 1,
            scopeKey: "chart",
            sqlKey: "SELECT 1",
            columns: [
              { id: "one", name: "one", dataType: "varchar", [key]: value },
            ],
          },
        },
      };
      expect(
        GadgetDescriptors.openBlock({ kind: "chart", settings }),
      ).toBeUndefined();
    },
  );

  it.each([
    [
      "outer setting",
      { ...makeChartSettings({ sql: "SELECT 1" }), future: true },
    ],
    [
      "query property",
      {
        ...makeChartSettings({ sql: "SELECT 1" }),
        query: { sql: "SELECT 1", future: true },
      },
    ],
    [
      "question form",
      {
        ...makeChartSettings({ sql: "SELECT 1" }),
        query: {
          sql: "SELECT 1",
          form: { datasetId: A, show: { type: "rows", columnName: "cases" } },
        },
      },
    ],
    [
      "column wrapper",
      {
        query: { sql: "SELECT 1" },
        columns: {
          keyedBy: "columnName",
          vizConfig: { vizType: "table" },
          registry: {},
        },
      },
    ],
    [
      "unknown chart type",
      {
        query: { sql: "SELECT 1" },
        columns: { keyedBy: "columnName", vizConfig: { vizType: "unknown" } },
      },
    ],
    [
      "registry version",
      {
        query: { sql: "SELECT 1" },
        columns: {
          keyedBy: "columnId",
          vizConfig: { vizType: "table" },
          registry: {
            version: 2,
            scopeKey: "chart",
            sqlKey: "SELECT 1",
            columns: [],
          },
        },
      },
    ],
    [
      "column id",
      {
        query: { sql: "SELECT 1" },
        columns: {
          keyedBy: "columnId",
          vizConfig: { vizType: "table" },
          registry: {
            version: 1,
            scopeKey: "chart",
            sqlKey: "SELECT 1",
            columns: [{ id: 4, name: "a", dataType: "varchar" }],
          },
        },
      },
    ],
    [
      "column name",
      {
        query: { sql: "SELECT 1" },
        columns: {
          keyedBy: "columnId",
          vizConfig: { vizType: "table" },
          registry: {
            version: 1,
            scopeKey: "chart",
            sqlKey: "SELECT 1",
            columns: [{ id: "a", dataType: "varchar" }],
          },
        },
      },
    ],
    [
      "column data type",
      {
        query: { sql: "SELECT 1" },
        columns: {
          keyedBy: "columnId",
          vizConfig: { vizType: "table" },
          registry: {
            version: 1,
            scopeKey: "chart",
            sqlKey: "SELECT 1",
            columns: [{ id: "a", name: "a", dataType: "made-up" }],
          },
        },
      },
    ],
  ] satisfies Array<[string, Json]>)(
    "locks settings with an invalid %s",
    (_name, settings) => {
      expect(
        GadgetDescriptors.openBlock({ kind: "chart", settings }),
      ).toBeUndefined();
    },
  );
});
