/** Chart descriptors keep stored settings, filter choices and publication safe. */
import { describe, expect, it } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors.ts";
import { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute.ts";
import { VizTypes } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs.ts";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";
import type { Json } from "$/types/database.types.ts";
import { makeChartSettings } from "./makeChartSettings.testUtils.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const FIELDS: SourceFields = {
  datasets: { [A]: ["month", "cases", "county"], [B]: ["county", "beds"] },
  caseTypes: { [B]: ["status"] },
};

describe("ChartGadgetDescriptor", () => {
  it("offers a column the chart does not show, so a page filter can reach it", () => {
    const settings = makeChartSettings({ sql: `SELECT "month", sum("cases") FROM "${A}" GROUP BY 1` });
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.getFilterFields(FIELDS)).toEqual([
      { datasetId: A, columnName: "month" },
      { datasetId: A, columnName: "cases" },
      { datasetId: A, columnName: "county" },
    ]);
  });

  it("offers columns from every dataset read, without borrowing another dataset's fields", () => {
    const settings = makeChartSettings({ sql: `SELECT a."county" FROM "${A}" a JOIN "${B}" b USING ("county")` });
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.getFilterFields(FIELDS)).toEqual([
      { datasetId: A, columnName: "month" },
      { datasetId: A, columnName: "cases" },
      { datasetId: A, columnName: "county" },
      { datasetId: B, columnName: "county" },
      { datasetId: B, columnName: "beds" },
    ]);
  });

  it("offers only existing result columns of a query it cannot parse", () => {
    const settings = makeChartSettings({
      sql: `SELECT "month", sum("cases") AS "cases" FROM "${A}" GROUP BY ALL`,
      resultColumnNames: ["month", "cases", "deleted"],
    });
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.getFilterFields(FIELDS)).toEqual([
      { datasetId: A, columnName: "month" },
      { datasetId: A, columnName: "cases" },
    ]);
  });

  it("excludes list result columns from fallback filter choices", () => {
    const settings = makeChartSettings({ sql: `SELECT * FROM "${A}" GROUP BY ALL` });
    if (settings.columns.keyedBy !== "columnId") {
      throw new Error("Expected a registry fixture");
    }
    settings.columns.registry.columns = settings.columns.registry.columns.map((column) => ({
      ...column, isArray: column.name === "month",
    }));
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.getFilterFields(FIELDS)).toEqual([
      { datasetId: A, columnName: "cases" },
    ]);
  });

  it("offers a scalar source column when a list result reuses its name", () => {
    const settings = makeChartSettings({
      sql: `SELECT list("county") AS "county" FROM "${A}"`,
      resultColumnNames: ["county"],
    });
    if (settings.columns.keyedBy !== "columnId") {
      throw new Error("Expected a registry fixture");
    }
    settings.columns.registry.columns = settings.columns.registry.columns.map((column) => ({
      ...column, isArray: true,
    }));
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.getFilterFields(FIELDS)).toEqual([
      { datasetId: A, columnName: "month" },
      { datasetId: A, columnName: "cases" },
      { datasetId: A, columnName: "county" },
    ]);
  });

  it.each([
    ["bar", { vizType: "bar", xAxisKey: "month", series: [{ key: "cases", label: "county" }] }, ["month", "cases"]],
    ["pie", { vizType: "pie", nameKey: "month", valueKey: "cases", seriesColors: { county: "red" } }, ["month", "cases"]],
    ["bubble", { vizType: "bubble", series: [{ key: "cases", xKey: "month", sizeKey: "county" }] }, ["month", "cases", "county"]],
    ["plugin", { vizType: "plugin", pluginId: "county", pluginVizId: "cases", columnSettings: { date: "month" }, settings: { label: "county" } }, ["month"]],
    ["table", { vizType: "table" }, []],
  ] satisfies Array<[string, Json, string[]]>)(
    "uses only column slots from a name-keyed %s config when SQL cannot be parsed",
    (_name, vizConfig, columnNames) => {
      const opened = GadgetDescriptors.openBlock({ kind: "chart", settings: {
        query: { sql: `SELECT * FROM "${A}" GROUP BY ALL` },
        columns: { keyedBy: "columnName", vizConfig },
      } });
      expect(opened?.getFilterFields(FIELDS)).toEqual(columnNames.map((columnName) => ({ datasetId: A, columnName })));
    },
  );

  it("offers no fields for a dataset whose columns are unavailable", () => {
    const settings = makeChartSettings({ sql: `SELECT * FROM "${A}"` });
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.getFilterFields({ datasets: {}, caseTypes: {} })).toEqual([]);
  });

  it("finds case and dataset sources while leaving maps empty", () => {
    const settings = makeChartSettings({ sql: `SELECT * FROM "${A}" JOIN "concept_${B}" c ON true` });
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.sources).toEqual({
      datasetIds: [A], caseTypeIds: [B], mapIds: [],
    });
  });

  it("refuses to publish a chart that reads cases", () => {
    const settings = makeChartSettings({ sql: `SELECT * FROM "${A}" JOIN "concept_${B}" c ON true` });
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.getPublishNeeds(FIELDS)).toEqual({ type: "refused", reason: "reads_cases" });
  });

  it("publishes only the dataset columns read by parsed SQL", () => {
    const settings = makeChartSettings({ sql: `SELECT "month", sum("cases") FROM "${A}" GROUP BY 1` });
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.getPublishNeeds(FIELDS)).toEqual({
      type: "data", datasets: [{ datasetId: A, columns: ["month", "cases"] }], mapIds: [], caseTypes: [],
    });
  });

  it("publishes all columns when SQL cannot be parsed", () => {
    const settings = makeChartSettings({ sql: `SELECT "month" FROM "${A}" GROUP BY ALL` });
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.getPublishNeeds(FIELDS)).toEqual({
      type: "data", datasets: [{ datasetId: A, columns: "all" }], mapIds: [], caseTypes: [],
    });
  });

  it("removes the author's question and form while retaining the drawn group count", () => {
    const settings = {
      ...makeChartSettings({ sql: "SELECT 1" }),
      query: { sql: "SELECT 1", question: "Why is Kern so bad?", form: { datasetId: A, show: { type: "rows" as const } } },
      topGroups: 12,
    };
    const saved = structuredClone(settings);
    const published = GadgetDescriptors.openBlock({ kind: "chart", settings })?.toPublished();
    expect(published).toEqual({ ...settings, query: { sql: "SELECT 1" } });
    expect(JSON.stringify(published)).not.toContain("Kern");
    expect(settings).toEqual(saved);
  });

  it.each([...VizTypes, "plugin"] as const)("keeps the chart settings for the %s renderer", (vizType) => {
    const settings = makeChartSettings({ sql: "SELECT 1", vizType });
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.toPublished()).toEqual({ ...settings, query: { sql: "SELECT 1" } });
  });

  it.each(["", " \n\t"]) ("is not ready for blank SQL %j", (sql) => {
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings: makeChartSettings({ sql }) })?.isReady).toBe(false);
  });

  it("is ready for nonblank SQL and offers no selection fields", () => {
    const opened = GadgetDescriptors.openBlock({ kind: "chart", settings: makeChartSettings({ sql: " SELECT 1 " }) });
    expect(opened?.isReady).toBe(true);
    expect(opened?.selectFields).toEqual([]);
  });

  it("retains loose visualization and registry metadata during publication", () => {
    const settings = {
      query: { sql: "SELECT 1" },
      columns: {
        keyedBy: "columnId",
        vizConfig: { vizType: "table", pageSize: 10 },
        registry: { version: 1, scopeKey: "chart", sqlKey: "SELECT 1", extra: { kept: true }, columns: [{ id: "one", name: "one", dataType: "bigint", sqlExpressionKey: "one" }] },
      },
    };
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.toPublished()).toEqual(settings);
  });

  it.each(ConceptAttribute.BUCKET_GRAINS)("preserves valid optional column metadata for %s buckets", (bucketGrain) => {
    const settings = {
      query: { sql: "SELECT 1" },
      columns: {
        keyedBy: "columnId",
        vizConfig: { vizType: "table" },
        registry: {
          version: 1, scopeKey: "chart", sqlKey: "SELECT 1",
          columns: [{
            id: "one", name: "one", dataType: "varchar", isArray: true,
            bucketGrain, expressionKey: "one", sqlExpressionKey: "list(one)",
            extra: { kept: true },
          }],
        },
      },
    };
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })?.toPublished()).toEqual(settings);
  });

  it.each([
    ["isArray", "true"],
    ["bucketGrain", "hour"],
    ["expressionKey", 1],
    ["sqlExpressionKey", false],
  ] satisfies Array<[string, Json]>)("locks malformed optional column metadata %s", (key, value) => {
    const settings = {
      query: { sql: "SELECT 1" },
      columns: {
        keyedBy: "columnId",
        vizConfig: { vizType: "table" },
        registry: {
          version: 1, scopeKey: "chart", sqlKey: "SELECT 1",
          columns: [{ id: "one", name: "one", dataType: "varchar", [key]: value }],
        },
      },
    };
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })).toBeUndefined();
  });

  it.each([
    ["outer setting", { ...makeChartSettings({ sql: "SELECT 1" }), future: true }],
    ["query property", { ...makeChartSettings({ sql: "SELECT 1" }), query: { sql: "SELECT 1", future: true } }],
    ["question form", { ...makeChartSettings({ sql: "SELECT 1" }), query: { sql: "SELECT 1", form: { datasetId: A, show: { type: "rows", columnName: "cases" } } } }],
    ["column wrapper", { query: { sql: "SELECT 1" }, columns: { keyedBy: "columnName", vizConfig: { vizType: "table" }, registry: {} } }],
    ["unknown chart type", { query: { sql: "SELECT 1" }, columns: { keyedBy: "columnName", vizConfig: { vizType: "unknown" } } }],
    ["registry version", { query: { sql: "SELECT 1" }, columns: { keyedBy: "columnId", vizConfig: { vizType: "table" }, registry: { version: 2, scopeKey: "chart", sqlKey: "SELECT 1", columns: [] } } }],
    ["column id", { query: { sql: "SELECT 1" }, columns: { keyedBy: "columnId", vizConfig: { vizType: "table" }, registry: { version: 1, scopeKey: "chart", sqlKey: "SELECT 1", columns: [{ id: 4, name: "a", dataType: "varchar" }] } } }],
    ["column name", { query: { sql: "SELECT 1" }, columns: { keyedBy: "columnId", vizConfig: { vizType: "table" }, registry: { version: 1, scopeKey: "chart", sqlKey: "SELECT 1", columns: [{ id: "a", dataType: "varchar" }] } } }],
    ["column data type", { query: { sql: "SELECT 1" }, columns: { keyedBy: "columnId", vizConfig: { vizType: "table" }, registry: { version: 1, scopeKey: "chart", sqlKey: "SELECT 1", columns: [{ id: "a", name: "a", dataType: "made-up" }] } } }],
  ] satisfies Array<[string, Json]>)("locks settings with an invalid %s", (_name, settings) => {
    expect(GadgetDescriptors.openBlock({ kind: "chart", settings })).toBeUndefined();
  });
});
