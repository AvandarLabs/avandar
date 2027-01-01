import { isDeepStrictEqual } from "node:util";
import { describe, expect } from "vitest";
import { applyFiltersToSql } from "$/models/DataPage/filters/applyFiltersToSql/applyFiltersToSql";
import { makeRuntimeColumnBindingsFromDataVizProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/makeSavedColumnBindingsFromDataVizProps/makeRuntimeColumnBindingsFromDataVizProps";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { convertFilters } from "../convertFilters/convertFilters";
import { isSameAsFilteringResult } from "../isSameAsFilteringResult/isSameAsFilteringResult";
/** Compares legacy and converted filters on DuckDB rows. */
import {
  itWithDuckDb as it,
  A,
  B,
  FROM,
  FIELDS,
  seed,
  rows as readRows,
  compare,
  discoverChartBindings,
} from "./sameNumbersFixtures";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { DataPageFilterTarget } from "@/views/DataPagesApp/DataPageFilterStateManager/makeColumnBindingsFromDataPageFilters/makeColumnBindingsFromDataPageFilters";

const QUERIES = [
  { name: "plain columns", sql: `SELECT county, cases ${FROM}` },
  {
    name: "group by field",
    sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY county`,
  },
  {
    name: "group by position",
    sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY 1`,
  },
  {
    name: "group by another name",
    columnName: "place",
    sql: `SELECT county AS place, sum(cases) AS c ${FROM} GROUP BY place`,
  },
  {
    name: "join",
    sql: `SELECT a.county, b.beds ${FROM} a JOIN "${B}" b ON a.county = b.county`,
  },
  { name: "limit", sql: `SELECT county, cases ${FROM} ORDER BY id LIMIT 2` },
  {
    name: "window",
    sql: `SELECT county, row_number() OVER (ORDER BY id) AS n ${FROM}`,
  },
  {
    name: "share",
    sql: `SELECT county, sum(cases) / sum(sum(cases)) OVER () AS share ${FROM} GROUP BY 1`,
  },
  {
    name: "common table expression",
    sql: `WITH k AS (SELECT county, cases ${FROM}) SELECT county, cases FROM k`,
  },
  {
    name: "union",
    sql: `SELECT county, cases ${FROM} UNION ALL SELECT county, cases ${FROM}`,
  },
  { name: "distinct", sql: `SELECT DISTINCT county, cases ${FROM}` },
  {
    name: "distinct on",
    sql: `SELECT DISTINCT ON (county) county, cases ${FROM} ORDER BY county, id`,
  },
  {
    name: "having",
    sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY 1 HAVING sum(cases) > 3`,
  },
  {
    name: "group by all",
    sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY ALL`,
  },
];

describe("filter conversion on seeded rows", () => {
  it("retains rows for equivalent source predicates and detects limit, window, and share differences", async ({
    connection,
  }) => {
    await seed(connection);
    const differences: string[] = [];
    for (const { name, sql, columnName = "county" } of QUERIES) {
      const { oldRows, newRows } = await compare({
        connection,
        sql,
        columnName,
      });
      if (isSameAsFilteringResult({ sql, columnName })) {
        expect(newRows, name).toEqual(oldRows);
      } else if (!isDeepStrictEqual(oldRows, newRows)) {
        differences.push(name);
      }
    }
    console.info("Converted filter changed rows for", differences.join(", "));
    expect(differences).toEqual(
      expect.arrayContaining(["limit", "window", "share"]),
    );
  });

  it("retains window ranks when a fixed predicate wraps a result-filtered CTE", async ({
    connection,
  }) => {
    await seed(connection);
    const sql = `WITH "${A}" AS (SELECT * FROM "${A}")
        SELECT county, row_number() OVER (ORDER BY id) AS n,
          CASE WHEN id = 4 THEN 'Excluded' ELSE 'Observed' END AS tag
        FROM "${A}"`;
    const county = {
      id: "county-control",
      filterId: "county",
      label: "County",
      columnName: "county",
      mode: "select_single",
      optionsRaw: "",
      defaultValue: "Kern",
    };
    const tag = {
      id: "tag",
      label: "Tag",
      columnName: "tag",
      mode: "select_single" as const,
      optionsRaw: "",
      defaultValue: "Observed",
    };
    const { filters, chartChanges } = convertFilters({
      fields: FIELDS,
      filterBlocks: [{ type: "Filter", props: county }],
      charts: [
        {
          block: {
            id: "chart",
            type: "gadget",
            kind: "chart",
            settings: {
              query: { sql },
              columns: {
                keyedBy: "columnName",
                vizConfig: { vizType: "table" },
              },
            },
          },
          props: {
            nlQuery: { rawSql: sql, prompt: "", generations: [] },
            columnBindingVersion: 0,
            vizType: "table",
            vizConfig: { vizType: "table" },
            globalFilterSubscription: {
              mode: "all",
              subscribedFilterIds: [],
            },
            localFilters: [tag],
          },
        },
      ],
    });
    expect(filters).toMatchObject([
      { id: "county", targets: [{ datasetId: A, columnName: "county" }] },
    ]);
    const settings = chartChanges.get("chart")?.settings as {
      query: { sql: string };
    };
    const converted = applyFiltersToSql({
      sql: settings.query.sql,
      filters: [
        {
          filterId: "county",
          label: "County",
          target: { datasetId: A, columnName: "county" },
          test: { in: ["Kern"] },
        },
      ],
      fields: FIELDS,
      resultColumns: ["county", "n", "tag"],
    });
    if (converted.status !== "applied") {
      throw new Error("Expected an applied county filter");
    }
    const oldSql = applyDataPageFiltersToSql({
      sql,
      filters: [
        {
          filterId: "county",
          label: "County",
          columnName: "county",
          operator: "equals",
          value: "Kern",
        },
        {
          filterId: "tag",
          label: "Tag",
          columnName: "tag",
          operator: "equals",
          value: "Observed",
        },
      ],
    });
    const oldRows = await readRows({ connection, sql: oldSql });
    expect(oldRows).toEqual([
      '["Kern","2","Observed"]',
      '["Kern","6","Observed"]',
    ]);
    expect(await readRows({ connection, sql: converted.sql })).toEqual(oldRows);
  });

  it.for([
    {
      oldColumn: "cases",
      sql: `SELECT county ${FROM}`,
      wasUnresolved: true,
      rows: 3,
    },
    {
      oldColumn: "county",
      sql: `SELECT county AS region ${FROM}`,
      wasUnresolved: false,
      rows: 3,
    },
    {
      oldColumn: "county",
      sql: `SELECT cases AS place ${FROM}`,
      wasUnresolved: false,
      rows: 7,
    },
  ])(
    "matches legacy filtering after an edit to $sql",
    async ({ oldColumn, sql, wasUnresolved, rows }, { connection }) => {
      await seed(connection);
      const previous = await discoverChartBindings({
        connection,
        sql: `SELECT ${oldColumn} AS place ${FROM}`,
      });
      const column = previous.columns[0];
      if (!column) {
        throw new Error("Expected a column in the original chart");
      }
      const target: DataPageFilterTarget = wasUnresolved
        ? { kind: "unresolved", columnName: "County", reason: "missing" }
        : {
            kind: "columnId",
            columnId: column.id,
            authoringColumnName: "County",
          };
      const props: DataVizPBlockProps = {
        nlQuery: { rawSql: sql, prompt: "", generations: [] },
        columnBindingVersion: 1,
        vizType: "table",
        vizConfig: { vizType: "table" },
        columnBindings: previous.registry,
        globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
        globalFilterTargets: { county: target },
        localFilters: [],
      };
      const current = await discoverChartBindings({
        connection,
        sql,
        previous: previous.registry,
      });
      const runtime = makeRuntimeColumnBindingsFromDataVizProps({
        props,
        schema: current,
        filters: [
          {
            filterId: "county",
            label: "County",
            columnName: "County",
            operator: "equals",
            value: "Kern",
          },
        ],
      });
      const legacy = applyDataPageFiltersToSql({
        sql,
        filters: runtime.global.resolvedFilters,
      });
      const { filters } = convertFilters({
        fields: FIELDS,
        filterBlocks: [
          {
            type: "Filter",
            props: {
              id: "control",
              filterId: "county",
              label: "County",
              columnName: "County",
              mode: "select_single",
              optionsRaw: "",
              defaultValue: "Kern",
            },
          },
        ],
        charts: [
          {
            props,
            block: {
              id: "chart",
              type: "gadget",
              kind: "chart",
              settings: {
                query: { sql },
                columns: {
                  keyedBy: "columnName",
                  vizConfig: { vizType: "table" },
                },
              },
            },
          },
        ],
      });
      const converted = applyFiltersToSql({
        sql,
        fields: FIELDS,
        resultColumns: current.columns.map(({ name }) => {
          return name;
        }),
        filters: filters.flatMap(({ id, label, targets }) => {
          return targets.map((field) => {
            return {
              filterId: id,
              label,
              target: field,
              test: { in: ["Kern"] },
            };
          });
        }),
      });
      if (converted.status !== "applied") {
        throw new Error("Expected an executable converted query");
      }
      const oldRows = await readRows({ connection, sql: legacy });
      expect(oldRows).toHaveLength(rows);
      expect(await readRows({ connection, sql: converted.sql })).toEqual(
        oldRows,
      );
    },
  );
});
