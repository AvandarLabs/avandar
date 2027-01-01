import { assert, expect } from "vitest";
import { makeConversionResultFromAvaPageConfig } from "../makeConversionResultFromAvaPageConfig";
import { makeChart, makeConfig, makeFilter } from "./makeAvaPageConfigs";
import {
  A,
  FIELDS,
  FROM,
  discoverChartBindings,
  itWithDuckDb as it,
  rows,
  seed,
} from "./sameNumbersFixtures";
import {
  convertSavedChart,
  getReboundChartUi,
  saveBar,
} from "./savedChartBindingsFixtures";

const TOTAL = "sum(cases) AS total";
const BOTH = ["county", "total"];

it.for([
  { projection: `${TOTAL}, count(*)`, kept: BOTH },
  { projection: `${TOTAL}, sum(cases)`, kept: BOTH },
  { projection: `${TOTAL}, avg(cases)`, kept: BOTH },
  { projection: `${TOTAL}, max(month)`, kept: BOTH },
  { projection: `${TOTAL}, sum("Total Cases")`, kept: BOTH },
  { projection: `${TOTAL}, count(*), min(cases)`, kept: BOTH },
  { projection: `${TOTAL}, avg(cases) AS a`, kept: BOTH },
  { projection: "sum(cases) AS renamed, sum(cases)", kept: ["county"] },
  {
    projection: "sum(cases)",
    legacyKept: ["county", "sum(cases)"],
    kept: ["county"],
  },
  {
    projection: "count(*)",
    savedProjection: "count(*) AS total",
    kept: ["county", "count_star()"],
  },
  {
    projection: `${TOTAL}, total`,
    groupBy: "county, a.total",
    kept: ["county"],
  },
  { projection: `${TOTAL}, count(DISTINCT cases)`, kept: [] },
  { projection: `${TOTAL}, sum(cases) + 1`, kept: [] },
])(
  "keeps the provable DuckDB bindings for $projection",
  async (test, { connection }) => {
    await seed(connection);
    await connection.run(`ALTER TABLE "${A}" ADD COLUMN "month" INTEGER`);
    await connection.run(`ALTER TABLE "${A}" ADD COLUMN "Total Cases" INTEGER`);
    await connection.run(`ALTER TABLE "${A}" ADD COLUMN total INTEGER`);
    const source = `${FROM} a`;
    const saved = await saveBar({
      connection,
      sql: `SELECT county, ${test.savedProjection ?? TOTAL} ${source} GROUP BY county`,
      axis: "county",
      series: "total",
    });
    const sql = `SELECT county, ${test.projection} ${source} GROUP BY ${test.groupBy ?? "county"}`;
    const legacy = await discoverChartBindings({
      connection,
      sql,
      previous: saved.registry,
    });
    const savedIds = new Set(
      saved.registry.columns.map(({ id }) => {
        return id;
      }),
    );
    const reused = legacy.columns.filter(({ id }) => {
      return savedIds.has(id);
    });
    expect(
      reused.map(({ name }) => {
        return name;
      }),
    ).toEqual(test.legacyKept ?? test.kept);

    const { registry, changes } = convertSavedChart({
      content: [
        makeChart({
          rawSql: sql,
          vizConfig: saved.vizConfig,
          columnBindings: saved.registry,
        }),
      ],
    });
    const expected = reused.flatMap(({ id, name }) => {
      return test.kept.includes(name) ? [{ id, name }] : [];
    });
    expect(
      registry.columns.map(({ id, name }) => {
        return { id, name };
      }),
    ).toEqual(expected);
    const losses = changes.filter(({ kind }) => {
      return kind === "chart_bindings_cleared";
    });
    expect(losses).toHaveLength(test.kept.length === 2 ? 0 : 1);
  },
);

type FilterTest = {
  currentProjection: string;
  filterKind: "page name" | "page ID" | "own ID";
  savedProjection?: string;
  columnName?: string;
};

const FILTER_CASES: FilterTest[] = [
  ...["count(*)", "sum(cases)", "avg(cases)"].flatMap((aggregate) => {
    return (["page name", "page ID", "own ID"] as const).map((filterKind) => {
      return { currentProjection: `${TOTAL}, ${aggregate}`, filterKind };
    });
  }),
  {
    savedProjection: "sum(cases)",
    currentProjection: "sum(cases)",
    filterKind: "own ID",
    columnName: "sum(cases)",
  },
  {
    savedProjection: `${TOTAL}, avg(cases)`,
    currentProjection: `${TOTAL}, avg(cases)`,
    filterKind: "own ID",
  },
];

it.for(FILTER_CASES)(
  "keeps the $filterKind filter at 7 for $currentProjection",
  async (test, { connection }) => {
    await seed(connection);
    const columnName = test.columnName ?? "total";
    const saved = await saveBar({
      connection,
      sql: `SELECT county, ${test.savedProjection ?? TOTAL} ${FROM} GROUP BY county`,
      axis: "county",
      series: columnName,
    });
    const columnId = saved.registry.columns.find(({ name }) => {
      return name === columnName;
    })?.id;
    assert(columnId);
    const filter = makeFilter({
      filterId: "total",
      columnName,
      defaultValue: "7",
    });
    const sql = `SELECT county, ${test.currentProjection} ${FROM} WHERE county IS NOT NULL GROUP BY county`;
    const chart = makeChart({
      rawSql: sql,
      vizConfig: saved.vizConfig,
      columnBindings: saved.registry,
      globalFilterTargets:
        test.filterKind === "page ID"
          ? {
              total: {
                kind: "columnId",
                columnId,
                authoringColumnName: columnName,
              },
            }
          : {},
      localFilters:
        test.filterKind === "own ID" ? [{ ...filter.props, columnId }] : [],
    });
    const content = test.filterKind === "own ID" ? [chart] : [chart, filter];
    const { registry, settings, changes } = convertSavedChart({ content });
    expect(changes).toContainEqual(
      expect.objectContaining({ kind: "filter_kept_in_query" }),
    );
    expect(settings.query.sql).toContain("'7'");
    expect(registry.sqlKey).toBe(settings.query.sql);
    expect(
      registry.columns.map(({ id }) => {
        return id;
      }),
    ).toEqual(
      saved.registry.columns.map(({ id }) => {
        return id;
      }),
    );
    expect((await getReboundChartUi({ connection, settings })).issues).toEqual(
      [],
    );
    expect(await rows({ connection, sql: settings.query.sql })).toHaveLength(1);
  },
);

it("reports a local filter when the aggregate loses its alias", async ({
  connection,
}) => {
  await seed(connection);
  const saved = await saveBar({
    connection,
    sql: `SELECT county, ${TOTAL} ${FROM} GROUP BY county`,
    axis: "county",
    series: "total",
  });
  const sql = `SELECT county, sum(cases) ${FROM} WHERE county IS NOT NULL GROUP BY county`;
  const { changes, settings } = convertSavedChart({
    content: [
      makeChart({
        rawSql: sql,
        vizConfig: saved.vizConfig,
        columnBindings: saved.registry,
        localFilters: [
          {
            ...makeFilter({ columnName: "total", defaultValue: "7" }).props,
            columnId: saved.registry.columns[1]?.id,
          },
        ],
      }),
    ],
  });
  expect(settings.query.sql).toBe(sql);
  expect(changes).toContainEqual(
    expect.objectContaining({ kind: "numbers_may_change" }),
  );
  expect(changes).toContainEqual(
    expect.objectContaining({ kind: "filter_removed" }),
  );
});

it('reports a page filter on the uncertain result name max("month")', () => {
  const config = makeConfig({
    version: 5,
    content: [
      makeChart({
        version: 0,
        rawSql: `SELECT county, max(month) ${FROM} GROUP BY county`,
      }),
      makeFilter({ columnName: 'max("month")', defaultValue: "7" }),
    ],
  });
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields: FIELDS,
  });
  assert(result.status === "converted");
  expect(result.changes).toContainEqual(
    expect.objectContaining({ kind: "numbers_may_change" }),
  );
  expect(result.changes).toContainEqual(
    expect.objectContaining({ kind: "filter_removed" }),
  );
  expect(result.changes).not.toContainEqual(
    expect.objectContaining({ kind: "filter_kept_in_query" }),
  );
});
