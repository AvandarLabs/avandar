/** Checks binding registries for current queries and fixed filters. */

import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { expect } from "vitest";
import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import { convertFilters } from "../convertFilters/convertFilters";
import { makeChart, makeFilter } from "../fixtures/makeAvaPageConfigs";
import {
  A,
  FIELDS,
  FROM,
  itWithDuckDb as it,
  legacyChart,
  seed,
} from "./sameNumbersFixtures";
import {
  convertSavedChart,
  getReboundChartUi,
  saveBar,
} from "./savedChartBindingsFixtures";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

it.for(["; -- by place\n", " ; ; ;"])(
  "keeps current opaque bindings with ending %j",
  async (ending, { connection }) => {
    await seed(connection);
    const baseSql = `SELECT upper(county) AS place, cases ${FROM}`;
    const sql = baseSql + ending;
    const saved = await saveBar({
      connection,
      sql: baseSql,
      axis: "place",
      series: "cases",
    });
    const { block, settings, registry, changes } = convertSavedChart({
      content: [
        makeChart({
          rawSql: sql,
          vizConfig: saved.vizConfig,
          columnBindings: {
            ...saved.registry,
            sqlKey: normalizeSqlForSubquery(sql),
          },
        }),
      ],
    });
    expect(changes).toEqual([]);
    expect(registry.columns).toEqual(saved.registry.columns);
    expect(
      ChartGadgetDescriptor.open(block.settings)?.toPublished(),
    ).toMatchObject({ columns: { registry } });
    expect((await getReboundChartUi({ connection, settings })).issues).toEqual(
      [],
    );
  },
);

it.for([
  {
    projection: "upper(county) AS place, sum(cases)",
    series: "sum(cases)",
    group: " GROUP BY county",
  },
  { projection: "upper(county) AS place, cases + 1", series: "(cases + 1)" },
  { projection: "* EXCLUDE (id), upper(county) AS place", series: "cases" },
  {
    projection: "*, upper(county) AS place",
    series: "cases",
    incompleteExport: true,
  },
])(
  "keeps every saved ID when fixing a filter on $projection",
  async (test, { connection }) => {
    await seed(connection);
    const sql = `SELECT ${test.projection} ${FROM}${test.group ?? ""}`;
    const saved = await saveBar({
      connection,
      sql,
      axis: "place",
      series: test.series,
    });
    const { registry, settings, changes } = convertSavedChart({
      content: [
        makeChart({
          rawSql: sql,
          vizConfig: saved.vizConfig,
          columnBindings: saved.registry,
        }),
        makeFilter({
          columnName: "place",
          label: "Place",
          defaultValue: "KERN",
        }),
      ],
      fields: test.incompleteExport
        ? { ...FIELDS, datasets: { [A]: ["county", "cases"] } }
        : FIELDS,
    });
    expect(settings.query.sql).toContain("\"place\" = 'KERN'");
    expect(
      changes.map(({ kind }) => {
        return kind;
      }),
    ).not.toContain("chart_bindings_cleared");
    expect(registry.columns).toEqual(saved.registry.columns);
    expect((await getReboundChartUi({ connection, settings })).issues).toEqual(
      [],
    );
  },
);

it("does not rekey another query's registry while fixing a filter", async ({
  connection,
}) => {
  await seed(connection);
  const sql = `SELECT upper(county) AS place, cases ${FROM}`;
  const { registry, vizConfig } = await saveBar({
    connection,
    sql,
    axis: "place",
    series: "cases",
  });
  const { props, block } = legacyChart({ id: "chart", sql });
  const current = {
    ...props,
    vizConfig,
    columnBindingVersion: 1 as const,
    columnBindings: registry,
    globalFilterTargets: {},
    localFilters: [],
  };
  const staleBlock: DataPageDocument.GadgetBlock = {
    ...block,
    settings: {
      query: { sql },
      columns: {
        keyedBy: "columnId",
        vizConfig,
        registry: {
          ...registry,
          sqlKey: "SELECT 1",
          columns: [...registry.columns],
        },
      },
    },
  };
  const { changes, chartChanges } = convertFilters({
    charts: [{ block: staleBlock, props: current }],
    filterBlocks: [makeFilter({ columnName: "place", defaultValue: "KERN" })],
    fields: FIELDS,
  });
  expect(chartChanges.get("chart")?.settings).toMatchObject({
    query: { sql: expect.stringContaining(`"place" = 'KERN'`) },
    columns: { registry: { sqlKey: "", columns: [] } },
  });
  expect(changes).toContainEqual(
    expect.objectContaining({
      blockId: "chart",
      kind: "chart_bindings_cleared",
    }),
  );
});
