import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import {
  DATASET_A,
  DATASET_B,
  FILTERED_QUERIES,
} from "$/models/DataPage/filters/applyFiltersToSql/__tests__/filteredQueries.testUtils.ts";
import { applyFiltersToSql } from "$/models/DataPage/filters/applyFiltersToSql/applyFiltersToSql.ts";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope.ts";
import { makeFilterCondition } from "$/models/DataPage/filters/makeFilterCondition/makeFilterCondition.ts";
import { makeChartSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/__tests__/makeChartSettings.testUtils.ts";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types.ts";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";

const FIELDS: SourceFields = {
  datasets: {
    [DATASET_A]: ["county", "month", "cases"],
    [DATASET_B]: ["county", "beds"],
  },
  caseTypes: {},
};
const KERN: AppliedFilter = {
  filterId: "f1",
  label: "County",
  target: { datasetId: DATASET_A, columnName: "county" },
  test: { in: ["Kern"] },
};
const MAY: AppliedFilter = {
  filterId: "f2",
  label: "Month",
  target: { datasetId: DATASET_A, columnName: "month" },
  test: { in: ["5"] },
};
const KERN_CONDITION = makeFilterCondition({
  columnName: "county",
  test: { in: ["Kern"] },
});

describe("applyFiltersToSql", () => {
  it("returns the query as it is when there are no filters", () => {
    const sql = FILTERED_QUERIES.grouping;

    expect(applyFiltersToSql({ sql, filters: [], fields: FIELDS })).toEqual({
      status: "applied",
      sql,
    });
  });

  it("puts one filtered copy of a dataset in front of the query's own text", () => {
    const sql = FILTERED_QUERIES.grouping;
    const conditions = [
      KERN_CONDITION,
      makeFilterCondition({ columnName: "month", test: { in: ["5"] } }),
    ];

    expect(
      applyFiltersToSql({ sql, filters: [KERN, MAY], fields: FIELDS }),
    ).toEqual({
      status: "applied",
      sql:
        `WITH "${DATASET_A}" AS (SELECT * FROM "${DATASET_A}" ` +
        `WHERE ${conditions.join(" AND ")}) ${sql}`,
    });
  });

  it("reads many leading comments without slowing down", () => {
    const sql = `${"/* c */\n".repeat(200)}${FILTERED_QUERIES.grouping}`;
    const startedAt = performance.now();

    const result = applyFiltersToSql({ sql, filters: [KERN], fields: FIELDS });

    expect(performance.now() - startedAt).toBeLessThan(1_000);
    expect(result).toEqual({
      status: "applied",
      sql:
        `WITH "${DATASET_A}" AS (SELECT * FROM "${DATASET_A}" ` +
        `WHERE ${KERN_CONDITION}) ${sql}`,
    });
  });

  it("filters the result of a query it cannot parse, when it returns the field", () => {
    const sql = FILTERED_QUERIES.unreadable;

    expect(
      applyFiltersToSql({
        sql,
        filters: [KERN],
        fields: FIELDS,
        resultColumns: ["county", "n"],
      }),
    ).toEqual({
      status: "applied",
      sql: `SELECT * FROM (${sql}) AS "_page_result" WHERE ${KERN_CONDITION}`,
    });
  });

  it("cannot follow when the query cannot be parsed and has no such field", () => {
    expect(
      applyFiltersToSql({
        sql: `SELECT count(*) AS n FROM "${DATASET_A}" GROUP BY ALL`,
        filters: [KERN],
        fields: FIELDS,
        resultColumns: ["n"],
      }),
    ).toEqual({ status: "cannot", filterIds: ["f1"] });
  });

  it("cannot filter a result whose columns it was not told", () => {
    expect(
      applyFiltersToSql({
        sql: FILTERED_QUERIES.unreadable,
        filters: [KERN, MAY],
        fields: FIELDS,
      }),
    ).toEqual({ status: "cannot", filterIds: ["f1", "f2"] });
  });

  it("wraps only the last of several statements", () => {
    const last = `SELECT ';' AS "county" -- one; two`;

    expect(
      applyFiltersToSql({
        sql: `SELECT ';'; ${last}\n;`,
        filters: [KERN],
        fields: FIELDS,
        resultColumns: ["county"],
      }),
    ).toEqual({
      status: "applied",
      sql:
        `SELECT ';'; SELECT * FROM (SELECT ';' AS "county") ` +
        `AS "_page_result" WHERE ${KERN_CONDITION}`,
    });
  });

  it.each([
    [
      "a dataset the query does not read",
      { datasetId: DATASET_B, columnName: "county" },
    ],
    ["a field that is gone", { datasetId: DATASET_A, columnName: "district" }],
    ["a case type", { caseTypeId: "case-type", fieldId: "county" }],
  ])("cannot follow a filter on %s", (_, target) => {
    expect(
      applyFiltersToSql({
        sql: FILTERED_QUERIES.grouping,
        filters: [{ ...KERN, target }],
        fields: FIELDS,
      }),
    ).toEqual({ status: "cannot", filterIds: ["f1"] });
  });

  it.each(Object.entries(FILTERED_QUERIES))(
    "agrees with BlockFilterScope about the query: %s",
    (_, sql) => {
      const resultColumnNames = ["county", "n"];
      const filter = {
        id: "f1",
        label: "County",
        mode: "select_multi" as const,
        options: [],
        defaults: [],
        targets: [{ datasetId: DATASET_A, columnName: "county" }],
      };
      const { applied } = BlockFilterScope.get({
        block: {
          type: "gadget",
          id: "block",
          kind: "chart",
          settings: makeChartSettings({ sql, resultColumnNames }),
        },
        filters: [filter],
        choices: { f1: { in: ["Kern"] } },
        fields: FIELDS,
      });

      expect(applied.map(prop("filterId"))).toEqual(["f1"]);
      expect(
        applyFiltersToSql({
          sql,
          filters: applied,
          fields: FIELDS,
          resultColumns: resultColumnNames,
        }).status,
      ).toBe("applied");
    },
  );
});
