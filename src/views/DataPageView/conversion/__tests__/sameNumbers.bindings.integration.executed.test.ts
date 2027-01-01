/** Compares legacy and converted filters on DuckDB rows. */

import { describe, expect } from "vitest";
import { makeLocalFilterColumnBindingsFromLocalFilters } from "@/views/DataPagesApp/DataPageFilterStateManager/makeLocalFilterColumnBindingsFromLocalFilters/makeLocalFilterColumnBindingsFromLocalFilters";
import { bindChartColumns } from "../../gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import { convertFilters } from "../convertFilters/convertFilters";
import {
  itWithDuckDb as it,
  A,
  FROM,
  FIELDS,
  seed,
  rows,
  discoverChartBindings,
  discoverResultColumns,
  legacyChart,
  convertChartBlock,
  readFilteredChart,
} from "./sameNumbersFixtures";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";

describe("filter conversion on seeded rows", () => {
  it("keeps customized chart slots bound after fixing a computed filter in SQL", async ({
    connection,
  }) => {
    await seed(connection);
    const sql = `SELECT county, cases, cases * 2 AS adjusted ${FROM}`;
    const columns = await discoverResultColumns({ connection, sql });
    const { vizConfig, registry } = bindChartColumns({
      blockId: "chart",
      columns,
      settings: {
        query: { sql },
        columns: {
          keyedBy: "columnName",
          vizConfig: {
            vizType: "bar",
            layout: "group",
            withLegend: false,
            xAxisKey: "county",
            series: [
              {
                key: "adjusted",
                label: "Adjusted cases",
                color: "orange",
                renderAs: "bar",
              },
            ],
          },
        },
      },
    });
    const props = {
      ...legacyChart({ sql, id: "chart" }).props,
      vizType: "bar" as const,
      vizConfig,
      columnBindingVersion: 1 as const,
      columnBindings: registry,
      globalFilterTargets: {},
      localFilters: [
        {
          id: "adjusted",
          label: "Adjusted",
          columnId: registry.columns.find(({ name }) => {
            return name === "adjusted";
          })!.id,
          mode: "select_single" as const,
          optionsRaw: "",
          defaultValue: "10",
        },
      ],
    };
    const block = convertChartBlock(props);
    const { chartChanges } = convertFilters({
      charts: [{ block, props }],
      filterBlocks: [],
      fields: FIELDS,
    });
    const settings = chartChanges.get(block.id)
      ?.settings as ChartGadgetSettings;
    expect(settings.query.sql).toContain("\"adjusted\" = '10'");
    const wrappedColumns = await discoverResultColumns({
      connection,
      sql: settings.query.sql,
    });
    const rebound = bindChartColumns({
      blockId: block.id,
      columns: wrappedColumns,
      settings,
    });
    expect(
      rebound.columns.map(({ id }) => {
        return id;
      }),
    ).toEqual(
      registry.columns.map(({ id }) => {
        return id;
      }),
    );
    expect(rebound.vizConfig).toEqual(vizConfig);
    expect(await rows({ connection, sql: settings.query.sql })).toEqual([
      '["Kern",5,10]',
      '["Kern",5,10]',
    ]);
  });

  it("reports and clears bindings when a fixed wrapper has an unpredictable result shape", async ({
    connection,
  }) => {
    await seed(connection);
    const sql = `SELECT county, cases * 2 AS adjusted, cases + 1 ${FROM}`;
    const columns = await discoverResultColumns({ connection, sql });
    const { vizConfig, registry } = bindChartColumns({
      blockId: "chart",
      columns,
      settings: {
        query: { sql },
        columns: {
          keyedBy: "columnName",
          vizConfig: {
            vizType: "bar",
            layout: "group",
            withLegend: false,
            xAxisKey: "county",
            series: [
              {
                key: "adjusted",
                label: "Adjusted",
                color: "orange",
                renderAs: "bar",
              },
            ],
          },
        },
      },
    });
    const props = {
      ...legacyChart({ sql, id: "chart" }).props,
      vizType: "bar" as const,
      vizConfig,
      columnBindingVersion: 1 as const,
      columnBindings: registry,
      globalFilterTargets: {},
      localFilters: [
        {
          id: "adjusted",
          label: "Adjusted",
          columnId: registry.columns.find(({ name }) => {
            return name === "adjusted";
          })!.id,
          mode: "select_single" as const,
          optionsRaw: "",
          defaultValue: "10",
        },
      ],
    };
    const block = convertChartBlock(props);
    const { chartChanges, changes } = convertFilters({
      charts: [{ block, props }],
      filterBlocks: [],
      fields: FIELDS,
    });
    const settings = chartChanges.get(block.id)
      ?.settings as ChartGadgetSettings;
    expect(changes).toContainEqual({
      blockId: "chart",
      kind: "chart_bindings_cleared",
      detail: expect.any(String),
    });
    expect(
      JSON.stringify(
        changes.filter(({ kind }) => {
          return kind === "chart_bindings_cleared";
        }),
      ),
    ).not.toContain("adjusted");
    expect(settings.columns).toMatchObject({
      registry: { sqlKey: "", columns: [] },
    });
    expect(JSON.stringify(settings.columns)).not.toContain(sql);
    const rebound = bindChartColumns({
      blockId: block.id,
      columns: await discoverResultColumns({
        connection,
        sql: settings.query.sql,
      }),
      settings,
    });
    expect(
      rebound.columns.map(({ id }) => {
        return id;
      }),
    ).not.toEqual(
      registry.columns.map(({ id }) => {
        return id;
      }),
    );
    expect(await rows({ connection, sql: settings.query.sql })).toEqual([
      '["Kern",10,6]',
      '["Kern",10,6]',
    ]);
  });

  it.for([
    { edit: "renamed", projection: "tags AS new_tags" },
    { edit: "duplicated", projection: "tags AS old_tags, tags AS copy_tags" },
    {
      edit: "duplicated with a saved period",
      projection: "tags AS old_tags, tags AS copy_tags",
      bucketGrain: "month" as const,
    },
  ])(
    "discards a stale bound local list filter when its projection is $edit",
    async ({ projection, bucketGrain }, { connection }) => {
      await connection.run(
        `CREATE TABLE "${A}" AS SELECT * FROM (VALUES (['Kern']), (['Alpine'])) t(tags)`,
      );
      const oldSql = `SELECT tags AS old_tags FROM main."${A}"`;
      const sql = `SELECT ${projection} FROM main."${A}"`;
      const previous = await discoverChartBindings({
        connection,
        sql: oldSql,
      });
      const previousRegistry = bucketGrain
        ? {
            ...previous.registry,
            columns: previous.registry.columns.map((column) => {
              return {
                ...column,
                bucketGrain,
              };
            }),
          }
        : previous.registry;
      const current = await discoverChartBindings({
        connection,
        sql,
        previous: previousRegistry,
      });
      expect(current.columns[0]?.id).toBe(previous.columns[0]?.id);
      const localFilters = [
        {
          id: "tags",
          label: "Tags",
          columnId: previous.columns[0]!.id,
          mode: "contains" as const,
          optionsRaw: "",
          defaultValue: "Kern",
        },
      ];
      const legacy = makeLocalFilterColumnBindingsFromLocalFilters({
        filters: localFilters,
        columns: current.columns,
        valuesById: { tags: "Kern" },
      });
      expect(legacy.issues).toEqual([
        { target: "tags", reason: "unsupported" },
      ]);
      expect(legacy.resolvedFilters).toEqual([]);
      const props = {
        ...legacyChart({ sql, id: "chart" }).props,
        columnBindingVersion: 1 as const,
        columnBindings: previousRegistry,
        localFilters,
        globalFilterTargets: {},
      };
      const block = convertChartBlock(props);
      const { chartChanges, changes } = convertFilters({
        charts: [{ block, props }],
        filterBlocks: [],
        fields: { datasets: { [A]: ["tags"] }, caseTypes: {} },
      });
      expect(changes).toContainEqual({
        blockId: "chart",
        kind: "filter_removed",
        detail: expect.stringMatching(/Tags.*list/i),
        filterRef: { scope: "local", ownerId: "chart", id: "tags", index: 0 },
      });
      const converted = { ...block, ...chartChanges.get(block.id) };
      expect(
        await rows({
          connection,
          sql: (converted.settings as ChartGadgetSettings).query.sql,
        }),
      ).toEqual(await rows({ connection, sql }));
    },
  );

  it("discards a bound local list filter without fixing it in the chart query", async ({
    connection,
  }) => {
    await seed(connection);
    const sql = `SELECT list_value(county) AS tags ${FROM}`;
    const schema = await discoverChartBindings({ connection, sql });
    const localFilters = [
      {
        id: "tags",
        label: "Tags",
        columnId: schema.columns[0]!.id,
        mode: "contains" as const,
        optionsRaw: "",
        defaultValue: "Kern",
      },
    ];
    const props = {
      ...legacyChart({ sql, id: "chart" }).props,
      columnBindingVersion: 1 as const,
      columnBindings: schema.registry,
      localFilters,
      globalFilterTargets: {},
    };
    const block = convertChartBlock(props);
    const legacy = makeLocalFilterColumnBindingsFromLocalFilters({
      filters: localFilters,
      columns: schema.columns,
      valuesById: { tags: "Kern" },
    });
    expect(legacy.issues).toEqual([{ target: "tags", reason: "unsupported" }]);
    expect(legacy.resolvedFilters).toEqual([]);
    const { chartChanges, changes } = convertFilters({
      charts: [{ block, props }],
      filterBlocks: [],
      fields: FIELDS,
    });
    expect(changes).toContainEqual({
      blockId: "chart",
      kind: "filter_removed",
      detail: expect.stringMatching(/Tags.*list/i),
      filterRef: { scope: "local", ownerId: "chart", id: "tags", index: 0 },
    });
    expect(chartChanges.get(block.id)).toBeUndefined();
    const converted = readFilteredChart({
      block: { ...block, ...chartChanges.get(block.id) },
      filters: [],
      fields: FIELDS,
    });
    expect(await rows({ connection, sql: converted.sql })).toEqual(
      await rows({ connection, sql }),
    );
  });
});
