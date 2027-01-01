/** Compares legacy and converted filters on DuckDB rows. */

import { describe, expect } from "vitest";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { convertFilters } from "../convertFilters/convertFilters";
import {
  itWithDuckDb as it,
  A,
  FROM,
  FIELDS,
  rows,
  discoverChartBindings,
  legacyChart,
  convertChartBlock,
  readFilteredChart,
} from "./sameNumbersFixtures";

describe("filter conversion on seeded rows", () => {
  it("reports each chart where the page filter also narrows another source field", async ({
    connection,
  }) => {
    await connection.run(`CREATE TABLE "${A}" AS SELECT * FROM (VALUES
        (1, 'Kern', 'Alpine'), (2, 'Alpine', 'Kern'), (3, 'Kern', 'Kern')
      ) t(id, home_county, work_county)`);
    const fields = {
      datasets: { [A]: ["id", "home_county", "work_county"] },
      caseTypes: {},
    };
    const home = legacyChart({
      sql: `SELECT id, home_county AS place ${FROM}`,
      id: "home",
    });
    const work = legacyChart({
      sql: `SELECT id, work_county AS place ${FROM}`,
      id: "work",
    });
    const { filters, chartChanges, changes } = convertFilters({
      charts: [home, work],
      fields,
      filterBlocks: [
        {
          type: "Filter",
          props: {
            id: "control",
            filterId: "place",
            label: "County",
            columnName: "place",
            mode: "select_single",
            optionsRaw: "Kern, Alpine",
            defaultValue: "Kern",
          },
        },
      ],
    });
    for (const { props, block } of [home, work]) {
      const legacy = applyDataPageFiltersToSql({
        sql: props.nlQuery.rawSql,
        filters: [
          {
            filterId: "place",
            label: "County",
            columnName: "place",
            operator: "equals",
            value: "Kern",
          },
        ],
      });
      expect(await rows({ connection, sql: legacy })).toEqual([
        block.id === "home" ? '[1,"Kern"]' : '[2,"Kern"]',
        '[3,"Kern"]',
      ]);
      const converted = readFilteredChart({
        block: { ...block, ...chartChanges.get(block.id) },
        filters,
        fields,
      });
      expect(converted.targets).toEqual(
        ["home_county", "work_county"].map((columnName) => {
          return {
            datasetId: A,
            columnName,
          };
        }),
      );
      expect(await rows({ connection, sql: converted.sql })).toEqual([
        '[3,"Kern"]',
      ]);
    }
    expect(
      changes.filter(({ kind }) => {
        return kind === "numbers_may_change";
      }),
    ).toEqual([
      {
        blockId: "home",
        kind: "numbers_may_change",
        detail: expect.stringMatching(/also filters.*work_county/i),
      },
      {
        blockId: "work",
        kind: "numbers_may_change",
        detail: expect.stringMatching(/also filters.*home_county/i),
      },
    ]);
  });

  it.for([
    {
      location: "page",
      path: "source",
      sql: `SELECT county ${FROM}`,
      mode: "select_single",
      defaultValue: "Kern",
      value: "Kern",
      expected: '["Kern"]',
      warnAboutStart: false,
    },
    {
      location: "own",
      path: "result",
      sql: `SELECT county FROM main."${A}"`,
      mode: "select_multi",
      defaultValue: '[" Kern "]',
      value: [" Kern "],
      expected: '[" Kern "]',
      warnAboutStart: true,
    },
  ] as const)(
    "reports trim-dependent $location select matches when filtering the $path",
    async (
      {
        location,
        path,
        sql,
        mode,
        defaultValue,
        value,
        expected,
        warnAboutStart,
      },
      { connection },
    ) => {
      await connection.run(`CREATE TABLE "${A}" AS SELECT * FROM (VALUES
        ('Kern'), (' Kern '), ('Kern County'), ('Alpine')
      ) t(county)`);
      const filter = {
        id: "county",
        label: "County",
        mode,
        optionsRaw: "",
        defaultValue,
      };
      const schema = await discoverChartBindings({ connection, sql });
      const props = {
        ...legacyChart({ sql, id: "chart" }).props,
        columnBindingVersion: 1 as const,
        columnBindings: schema.registry,
        globalFilterTargets: {},
        localFilters:
          location === "own"
            ? [{ ...filter, columnId: schema.columns[0]!.id }]
            : [],
      };
      const block = convertChartBlock(props);
      const { filters, chartChanges, changes } = convertFilters({
        charts: [{ block, props }],
        fields: FIELDS,
        filterBlocks:
          location === "page"
            ? [
                {
                  type: "Filter",
                  props: {
                    ...filter,
                    filterId: "county",
                    columnName: "county",
                  },
                },
              ]
            : [],
      });
      const legacy = applyDataPageFiltersToSql({
        sql,
        filters: [
          {
            filterId: "county",
            label: "County",
            columnName: "county",
            operator: mode === "select_multi" ? "in" : "equals",
            value,
          },
        ],
      });
      expect(GadgetSql.canFilterSourceRows(sql)).toBe(path === "source");
      expect(await rows({ connection, sql: legacy })).toEqual([expected]);
      const converted = readFilteredChart({
        block: { ...block, ...chartChanges.get(block.id) },
        filters,
        fields: FIELDS,
        resultColumns: ["county"],
      });
      expect(await rows({ connection, sql: converted.sql })).toEqual([
        '[" Kern "]',
        '["Kern"]',
      ]);
      const notices = changes.filter(({ kind }) => {
        return kind === "filter_text_pattern";
      });
      expect(notices).toEqual(
        warnAboutStart
          ? [
              {
                blockId: "chart",
                kind: "filter_text_pattern",
                detail: expect.stringMatching(
                  /County.*leading and trailing spaces/i,
                ),
              },
            ]
          : [],
      );
    },
  );
});
