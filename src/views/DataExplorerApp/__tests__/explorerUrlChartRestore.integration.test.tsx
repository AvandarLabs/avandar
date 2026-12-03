import { Model } from "@avandar/models";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { act, cleanup, screen, waitFor } from "@/test-utils";
import { EMPTY_EXPLORER_URL_SEARCH } from "@/views/DataExplorerApp/DataExplorerUrlState";
import {
  INVALID_PLUGIN_CHART_URL,
  PLUGIN_CHART_URL,
  STYLED_CHART_URL,
  STYLED_REVENUE_SERIES,
  createSourceColumn,
  getRenderedBarChart,
  getRenderedPluginVizConfig,
  renderExplorerSession,
} from "./explorerUrlChartRestore.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PartialStructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery.types";
import type { BarChartProps } from "./explorerUrlChartRestore.fixtures";
import type { DataExplorerUrlSearch } from "@/views/DataExplorerApp/DataExplorerUrlState";
import type { ReactNode } from "react";

type DataQueryOptions = {
  query: PartialStructuredQuery;
  rawSql: string | undefined;
  isStructuredQueryInSync?: boolean;
};

const fixtures = vi.hoisted(() => {
  return {
    datasets: [] as unknown[],
    datasetColumns: [] as unknown[],
    isQueryPending: false,
    resultsBySql: new Map<string, unknown>(),
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "ws-1", slug: "acme" };
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [fixtures.datasets, false, {}];
      },
    },
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        return [fixtures.datasetColumns, false, {}];
      },
    },
  };
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return {
    ConceptClient: {
      useGetAll: () => {
        return [[], false, {}];
      },
    },
  };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      useGetAll: () => {
        return [undefined, false, {}];
      },
    },
  };
});
vi.mock(
  "@/views/DataExplorerApp/makeExecutableQueryFromManualQuery/makeExecutableQueryFromManualQuery",
  async (importOriginal) => {
    return {
      ...(await importOriginal<object>()),
      buildDataSourceCommitOptions: async () => {
        return undefined;
      },
    };
  },
);
vi.mock(
  "@/views/DataExplorerApp/useSyncLargeDatasetAutoLimit/useSyncLargeDatasetAutoLimit",
  () => {
    return {
      useSyncLargeDatasetAutoLimit: () => {
        return undefined;
      },
    };
  },
);
// Echoes the SQL the Explorer asked for, so a result always belongs to the
// query that is on screen, exactly as a completed execution would.
vi.mock("@/views/DataExplorerApp/useDataQuery/useDataQuery", async () => {
  const { selectSqlToExecute } =
    await import("@/views/DataExplorerApp/selectSqlToExecute/selectSqlToExecute");
  return {
    useDataQuery: (options: DataQueryOptions) => {
      const sql = selectSqlToExecute({
        rawSql: options.rawSql,
        isStructuredQueryInSync: options.isStructuredQueryInSync ?? true,
        executionQuery: options.query,
      });
      if (sql === undefined || fixtures.isQueryPending) {
        return [
          undefined,
          fixtures.isQueryPending,
          { isError: false, isSuccess: false },
        ];
      }
      const result = fixtures.resultsBySql.get(sql) ?? {
        id: `result-${fixtures.resultsBySql.size}`,
        columns: [
          { name: "quarter", dataType: "varchar" },
          { name: "revenue", dataType: "double" },
        ],
        data: [
          { quarter: "Q1", revenue: 10 },
          { quarter: "Q2", revenue: 20 },
        ],
        numRows: 2,
        executedSql: sql,
      };
      fixtures.resultsBySql.set(sql, result);
      return [result, false, { isError: false, isSuccess: true }];
    },
  };
});
vi.mock("@/lib/ui/viz/BarChart/BarChart", () => {
  return {
    BarChart: ({ xAxisKey, series }: BarChartProps) => {
      return (
        <output data-testid="bar-chart">
          {JSON.stringify({ xAxisKey, series })}
        </output>
      );
    },
  };
});
vi.mock("@/lib/ui/viz/LineChart/LineChart", () => {
  return {
    LineChart: () => {
      return <output data-testid="line-chart" />;
    },
  };
});
vi.mock("@/lib/plugins/vizs/PluginVizRenderer/PluginVizRenderer", () => {
  return {
    PluginVizRenderer: ({ vizConfig }: { vizConfig: unknown }) => {
      return (
        <output data-testid="plugin-viz">{JSON.stringify(vizConfig)}</output>
      );
    },
  };
});
vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({ children }: { children: ReactNode }) => {
      return <div>{children}</div>;
    },
  };
});
vi.mock("@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawer", () => {
  return {
    DataExplorerDrawer: () => {
      return null;
    },
  };
});
vi.mock(
  "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerSaveMenu",
  () => {
    return {
      DataExplorerSaveMenu: () => {
        return null;
      },
    };
  },
);
vi.mock("@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModal", () => {
  return {
    OpenDatasetModal: () => {
      return null;
    },
  };
});

beforeEach(() => {
  fixtures.datasets = [
    Model.make("Dataset", { id: "sales", name: "sales" }) as Dataset.T,
  ];
  fixtures.datasetColumns = [
    createSourceColumn({ name: "quarter", dataType: "varchar" }),
    createSourceColumn({ name: "revenue", dataType: "double" }),
  ];
  fixtures.isQueryPending = false;
});

afterEach(() => {
  cleanup();
  fixtures.resultsBySql.clear();
});

it("restores a styled bar chart from the URL of a reloaded Explorer tab", async () => {
  const writtenUrls: DataExplorerUrlSearch[] = [];
  const firstTab = renderExplorerSession({
    urlSearch: EMPTY_EXPLORER_URL_SEARCH,
    onNavigate: (search) => {
      writtenUrls.push(search);
    },
  });
  const [quarter, revenue] = (fixtures.datasetColumns as DatasetColumn.T[]).map(
    (column) => {
      return QueryColumn.makeFromDatasetColumn(column);
    },
  );
  act(() => {
    const dispatch = firstTab.result.current[1];
    dispatch.setDataSource({ dataSource: fixtures.datasets[0] as Dataset.T });
    dispatch.setColumns([quarter!, revenue!]);
    dispatch.setVizConfig({
      vizType: "bar",
      layout: "group",
      withLegend: true,
      xAxisKey: quarter!.id,
      series: [{ key: revenue!.id, ...STYLED_REVENUE_SERIES }],
    });
  });
  const styledChart = {
    xAxisKey: "quarter",
    series: [{ key: "revenue", ...STYLED_REVENUE_SERIES }],
  };
  expect(await getRenderedBarChart()).toMatchObject(styledChart);
  await waitFor(() => {
    expect(writtenUrls.at(-1)?.vc).toBeDefined();
  });
  const reloadedUrl = writtenUrls.at(-1)!;
  firstTab.unmount();

  renderExplorerSession({ urlSearch: reloadedUrl, onNavigate: () => {} });

  expect(await getRenderedBarChart()).toMatchObject(styledChart);
});

it("keeps the restored chart in the URL while the reopened query has no result", async () => {
  fixtures.isQueryPending = true;
  const writtenUrls: DataExplorerUrlSearch[] = [];
  const session = renderExplorerSession({
    urlSearch: STYLED_CHART_URL,
    onNavigate: (search) => {
      writtenUrls.push(search);
    },
  });
  await waitFor(() => {
    expect(session.result.current[0].rawSql).toBe(STYLED_CHART_URL.sql);
  });
  await act(async () => {});

  expect(
    writtenUrls.filter((search) => {
      return search.vc !== STYLED_CHART_URL.vc;
    }),
  ).toEqual([]);
});

it("keeps a chart type chosen before the reopened query returns", async () => {
  fixtures.isQueryPending = true;
  const session = renderExplorerSession({
    urlSearch: STYLED_CHART_URL,
    onNavigate: () => {},
  });
  await waitFor(() => {
    expect(session.result.current[0].vizConfig.vizType).toBe("bar");
  });
  act(() => {
    session.result.current[1].setActiveVizType("line");
  });

  fixtures.isQueryPending = false;
  session.rerender();

  expect(await screen.findByTestId("line-chart")).toBeInTheDocument();
});

it("binds a plugin chart restored from the URL to the reopened result's columns", async () => {
  const session = renderExplorerSession({
    urlSearch: PLUGIN_CHART_URL,
    onNavigate: () => {},
  });

  await waitFor(() => {
    const quarterColumn = session.result.current[0].lastResultColumns?.find(
      (column) => {
        return column.name === "quarter";
      },
    );
    expect(getRenderedPluginVizConfig()).toEqual({
      vizType: "plugin",
      pluginId: "avandar.epidemiology",
      pluginVizId: "epicurve",
      columnSettings: { dateColumn: quarterColumn?.id },
      settings: { interval: "epiWeek" },
    });
  });
});

it("falls back to the table view when the URL's plugin chart config is invalid", async () => {
  const session = renderExplorerSession({
    urlSearch: INVALID_PLUGIN_CHART_URL,
    onNavigate: () => {},
  });
  await waitFor(() => {
    expect(session.result.current[0].rawSql).toBe(INVALID_PLUGIN_CHART_URL.sql);
  });
  await act(async () => {});

  expect(session.result.current[0].vizConfig).toEqual({ vizType: "table" });
});
