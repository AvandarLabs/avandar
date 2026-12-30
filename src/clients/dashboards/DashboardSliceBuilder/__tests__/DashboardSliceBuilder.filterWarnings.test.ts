/** Chart dependencies supplied to the planner with real filter bindings. */
import { describe, expect, it } from "vitest";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { makeRuntimeColumnBindingsFromDataVizProps } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/makeSavedColumnBindingsFromDataVizProps/makeRuntimeColumnBindingsFromDataVizProps";
import { applyDashboardFiltersToSql } from "@/views/DashboardApp/DashboardFilterStateManager/applyDashboardFiltersToSql/applyDashboardFiltersToSql";
import { DashboardSliceBuilder } from "../DashboardSliceBuilder";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Props } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { DashboardFilterRecord } from "@/views/DashboardApp/DashboardFilterStateManager/DashboardFilterStateManager";

const CASES_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const POPULATION_ID = "00000000-0000-4000-8000-000000000002" as Dataset.Id;
const FILTER: DashboardFilterRecord = {
  filterId: "county-filter",
  columnName: "county",
  label: "County",
  operator: "equals",
  value: "Alpine",
};
const FILTER_BLOCK = {
  type: "Filter",
  props: {
    id: "filter-block",
    filterId: FILTER.filterId,
    columnName: FILTER.columnName,
    label: FILTER.label,
    mode: "select_single",
    optionsRaw: "Alpine,Kern",
    defaultValue: "Alpine",
  },
};

function _makeChart(
  options: Readonly<{
    id: string;
    rawSql: string;
    columnNames: string[];
    subscribed?: boolean;
  }>,
) {
  const schema = reconcileQueryResultColumnBindings({
    scopeKey: options.id,
    sqlKey: options.rawSql,
    columns: options.columnNames.map((name) => {
      return { name, dataType: "varchar" };
    }),
    projections: [],
    previous: undefined,
  });
  const props: Props & { id: string } = {
    id: options.id,
    columnBindingVersion: 1,
    columnBindings: schema.registry,
    globalFilterTargets: {},
    globalFilterSubscription: {
      mode: options.subscribed === false ? "none" : "all",
      subscribedFilterIds: [],
    },
    localFilters: [],
    vizType: "table",
    vizConfig: { vizType: "table" },
    nlQuery: {
      rawSql: options.rawSql,
      prompt: "Cases by county",
      generations: [],
    },
  };
  return {
    block: { type: "DataViz", props },
    schema,
    runtime: makeRuntimeColumnBindingsFromDataVizProps({
      props,
      schema,
      filters: [FILTER],
    }),
  };
}

function _plan(content: unknown[]): ReturnType<typeof planPublishDatasets> {
  const dashboardConfig = { content: [FILTER_BLOCK, ...content] };
  return planPublishDatasets({
    settings: {
      version: 1,
      slices: {
        [CASES_ID]: { mode: "custom", columns: ["cases"], rowFilters: [] },
        [POPULATION_ID]: {
          mode: "custom",
          columns: ["population"],
          rowFilters: [],
        },
      },
    },
    datasets: [
      { id: CASES_ID, name: "Cases", availableColumns: ["county", "cases"] },
      {
        id: POPULATION_ID,
        name: "Population",
        availableColumns: ["county", "population"],
      },
    ],
    charts: DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
      dashboardConfig,
      allDatasetIds: [CASES_ID, POPULATION_ID],
    }),
    pageFilterColumns:
      DashboardSliceBuilder.getPageFilterColumnsFromDashboardConfig(
        dashboardConfig,
      ),
    maps: [],
  });
}

describe("page filter publication warnings", () => {
  it("names the chart whose resolved filter reads a held-back dataset column", () => {
    const chart = _makeChart({
      id: "cases-chart",
      rawSql: `SELECT county, cases FROM "${CASES_ID}"`,
      columnNames: ["county", "cases"],
    });
    const unrelated = _makeChart({
      id: "population-chart",
      rawSql: `SELECT population FROM "${POPULATION_ID}"`,
      columnNames: ["population"],
    });
    expect(chart.runtime.global.issues).toEqual([]);
    expect(chart.runtime.global.resolvedFilters).toEqual([FILTER]);
    expect(
      applyDashboardFiltersToSql({
        sql: chart.block.props.nlQuery.rawSql,
        filters: chart.runtime.global.resolvedFilters,
      }),
    ).toBe(
      `SELECT * FROM (SELECT county, cases FROM "${CASES_ID}") AS _ava_filtered WHERE "county" = 'Alpine'`,
    );

    const plan = _plan([chart.block, unrelated.block]);

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]).toEqual({
      datasetId: CASES_ID,
      columns: ["cases"],
      rowFilters: [],
      usedBy: ["cases-chart"],
    });
    expect(plan.warnings).toEqual([
      {
        kind: "held_back_columns",
        datasetId: CASES_ID,
        datasetName: "Cases",
        blockId: "cases-chart",
        chartName: "Cases by county",
        columnNames: ["county"],
      },
    ]);
    expect(unrelated.runtime.global.resolvedFilters).toEqual([]);
  });

  it("names the source column when a filter binds to the query alias", () => {
    const chart = _makeChart({
      id: "cases-chart",
      rawSql: `SELECT county AS district, cases FROM "${CASES_ID}"`,
      columnNames: ["district", "cases"],
    });
    const runtime = makeRuntimeColumnBindingsFromDataVizProps({
      props: {
        ...chart.block.props,
        columnBindingVersion: 1,
        columnBindings: chart.schema.registry,
        vizConfig: { vizType: "table" },
        localFilters: [],
        globalFilterTargets: {
          [FILTER.filterId]: {
            kind: "columnId",
            columnId: chart.schema.columns[0]!.id,
            authoringColumnName: "county",
          },
        },
      },
      schema: chart.schema,
      filters: [FILTER],
    });
    expect(runtime.global.resolvedFilters).toEqual([
      { ...FILTER, columnName: "district" },
    ]);

    expect(_plan([chart.block]).warnings).toEqual([
      {
        kind: "held_back_columns",
        datasetId: CASES_ID,
        datasetName: "Cases",
        blockId: "cases-chart",
        chartName: "Cases by county",
        columnNames: ["county"],
      },
    ]);
  });

  it("does not warn about an unrelated page filter that cannot bind to the chart", () => {
    const chart = _makeChart({
      id: "cases-chart",
      rawSql: `SELECT cases FROM "${CASES_ID}"`,
      columnNames: ["cases"],
    });
    expect(chart.runtime.global.resolvedFilters).toEqual([]);
    expect(chart.runtime.global.issues).toEqual([
      { target: "county-filter", reason: "missing" },
    ]);
    expect(_plan([chart.block]).warnings).toEqual([]);
  });

  it("does not treat a count result alias as a physical column dependency", () => {
    const chart = _makeChart({
      id: "count-chart",
      rawSql: `SELECT COUNT(*) AS county FROM "${CASES_ID}"`,
      columnNames: ["county"],
    });
    expect(chart.runtime.global.resolvedFilters).toEqual([FILTER]);
    expect(_plan([chart.block]).warnings).toEqual([]);
  });

  it("does not infer a dependency from an unsubscribed filter", () => {
    const chart = _makeChart({
      id: "cases-chart",
      rawSql: `SELECT cases FROM "${CASES_ID}"`,
      columnNames: ["cases"],
      subscribed: false,
    });
    expect(chart.runtime.global.resolvedFilters).toEqual([]);
    expect(chart.runtime.global.issues).toEqual([]);
    expect(_plan([chart.block]).warnings).toEqual([]);
  });
});
