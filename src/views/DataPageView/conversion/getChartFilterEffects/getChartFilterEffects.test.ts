/** Legacy result-column matching and its relationship to source fields. */
import { describe, expect, it } from "vitest";
import { getChartFilterEffects } from "./getChartFilterEffects";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const FIELDS = {
  datasets: { [A]: ["county", "month"], [B]: ["County"] },
  caseTypes: {},
};
const FIELD = {
  type: "field",
  target: { datasetId: A, columnName: "county" },
  keepsNumbers: true,
};

function _props(
  sql: string,
): Extract<DataVizPBlockProps, { columnBindingVersion: 0 }> {
  return {
    nlQuery: { rawSql: sql, prompt: "", generations: [] },
    columnBindingVersion: 0,
    vizType: "table",
    vizConfig: { vizType: "table" },
    localFilters: [],
    globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
  };
}

function _effect({
  sql,
  columnName = "county",
}: Readonly<{ sql: string; columnName?: string }>) {
  return getChartFilterEffects({
    props: _props(sql),
    fields: FIELDS,
  }).getEffect({ columnName });
}

describe("getChartFilterEffects", () => {
  it("follows a direct field under a result alias", () => {
    expect(
      _effect({
        sql: `SELECT t.county AS Place FROM "${A}" t`,
        columnName: "place",
      }),
    ).toEqual(FIELD);
  });

  it("follows a plain field through a common table expression with changed numbers possible", () => {
    expect(
      _effect({
        sql: `WITH k AS (SELECT county FROM "${A}") SELECT county FROM k`,
      }),
    ).toEqual({ ...FIELD, keepsNumbers: false });
  });

  it("treats a computation as computed even if it has the same name as a field", () => {
    expect(
      _effect({ sql: `SELECT upper(county) AS county FROM "${A}"` }),
    ).toEqual({
      type: "computed",
    });
  });

  it("skips a field absent from the result", () => {
    expect(_effect({ sql: `SELECT month FROM "${A}"` })).toEqual({
      type: "none",
    });
  });

  it("defers unreadable SQL to result filtering when the data has the field", () => {
    expect(
      _effect({ sql: `UNPARSABLE FROM "${A}"`, columnName: "COUNTY" }),
    ).toEqual(FIELD);
  });

  it("uses saved result names ahead of query projections", () => {
    const props: DataVizPBlockProps = {
      ..._props(`UNPARSABLE FROM "${A}"`),
      columnBindingVersion: 1,
      vizConfig: { vizType: "table" },
      columnBindings: {
        version: 1,
        scopeKey: "chart",
        sqlKey: `UNPARSABLE FROM "${A}"`,
        columns: [
          { id: "m" as QueryColumn.Id, name: "month", dataType: "varchar" },
        ],
      },
      localFilters: [],
      globalFilterTargets: {},
    };
    const effects = getChartFilterEffects({ props, fields: FIELDS });
    expect(effects.getEffect({ columnName: "county" })).toEqual({
      type: "none",
    });
    expect(
      effects.getEffect({ columnId: "m" as QueryColumn.Id }),
    ).toMatchObject({ type: "field", target: { columnName: "month" } });
  });

  it("prefers exact names before considering case-insensitive ones", () => {
    const sql = `SELECT county AS "Place", month AS "PLACE" FROM "${A}"`;
    expect(_effect({ sql, columnName: "Place" })).toEqual(FIELD);
    expect(_effect({ sql, columnName: "place" })).toEqual({ type: "none" });
  });

  it("skips an exact result name shared by two columns", () => {
    expect(
      _effect({ sql: `SELECT county, month AS county FROM "${A}"` }),
    ).toEqual({
      type: "none",
    });
  });

  it("uses the qualified column's source in a join", () => {
    expect(
      _effect({
        sql: `SELECT b."County" AS county FROM "${A}" a JOIN "${B}" b ON a.county = b."County"`,
      }),
    ).toEqual({
      type: "field",
      target: { datasetId: B, columnName: "County" },
      keepsNumbers: false,
    });
  });

  it("expands a qualified wildcard using only that table's fields", () => {
    expect(
      _effect({
        sql: `SELECT a.* FROM "${A}" a JOIN "${B}" b ON a.county = b."County"`,
      }),
    ).toEqual({ ...FIELD, keepsNumbers: false });
  });
});
