/**
 * Integration tests for chat viz reconciliation through the real
 * `DataExplorerApp` session (`useDataExplorerSession`,
 * `useQueryResultColumnBindings`, and `useSyncColumnBindingsToState`).
 *
 * Verifies the effect-ordering and cached-SQL invariants that reducer-only
 * tests cannot catch: remapping provisional SQL column IDs to structured IDs
 * before column-satisfaction checks run, settling cached identical SQL when
 * `pendingChatViz` changes, and falling back to table on incompatible columns.
 */
import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { TestProviders, act, cleanup, renderHook, waitFor } from "@/test-utils";
import { DataExplorerApp } from "@/views/DataExplorerApp/DataExplorerApp";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { EMPTY_EXPLORER_URL_SEARCH } from "@/views/DataExplorerApp/DataExplorerUrlState";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ReactNode } from "react";

const WEEKLY_SQL = 'SELECT "week", "cases" FROM "ds-weekly"';
const WEEKLY_FILTERED_SQL =
  'SELECT "week", "cases" FROM "ds-weekly" WHERE "cases" > 0';
const DUPLICATES_SQL = 'SELECT "record_id", "email" FROM "ds-requests"';

const QUERY_RESULTS_BY_SQL: Record<
  string,
  {
    columns: readonly QueryResult.Column[];
    data: Array<Record<string, unknown>>;
  }
> = {
  [WEEKLY_SQL]: {
    columns: [
      { name: "week", dataType: "date" },
      { name: "cases", dataType: "bigint" },
    ],
    data: [{ week: "2024-01-01", cases: 5 }],
  },
  [WEEKLY_FILTERED_SQL]: {
    columns: [
      { name: "week", dataType: "date" },
      { name: "cases", dataType: "bigint" },
    ],
    data: [{ week: "2024-01-01", cases: 5 }],
  },
  [DUPLICATES_SQL]: {
    columns: [
      { name: "record_id", dataType: "varchar" },
      { name: "email", dataType: "varchar" },
    ],
    data: [{ record_id: "r-1", email: "test@example.com" }],
  },
};

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "ws-1", slug: "acme" };
    },
  };
});
vi.mock("@/views/DataExplorerApp/useDataExplorerUrlSync", () => {
  return {
    useDataExplorerUrlSync: () => {
      return undefined;
    },
  };
});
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
vi.mock("@/views/DataExplorerApp/useDataQuery/useDataQuery", () => {
  return {
    useDataQuery: (options: Readonly<{ rawSql: string | undefined }>) => {
      const fixture =
        options.rawSql === undefined
          ? undefined
          : QUERY_RESULTS_BY_SQL[options.rawSql];
      if (!fixture || options.rawSql === undefined) {
        return [undefined, false, { isError: false, isSuccess: false }];
      }
      return [
        {
          id: options.rawSql,
          columns: fixture.columns,
          data: fixture.data,
          numRows: fixture.data.length,
          executedSql: options.rawSql,
        },
        false,
        { isError: false, isSuccess: true },
      ];
    },
  };
});
vi.mock("@/components/VisualizationContainer/VisualizationContainer", () => {
  return {
    VisualizationContainer: () => {
      return null;
    },
  };
});
vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({ children }: Readonly<{ children: ReactNode }>) => {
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

function _makeDatasetColumn(
  options: Readonly<{
    name: string;
    dataType: AvaDataType.T;
  }>,
): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: `dc_${options.name}` as DatasetColumn.Id,
    name: options.name,
    originalName: options.name,
    dataType: options.dataType,
    columnIdx: 0,
  }) as DatasetColumn.T;
}

function _renderExplorer() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(
    () => {
      return DataExplorerStateManager.useContext();
    },
    {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => {
        return (
          <TestProviders>
            <QueryClientProvider client={queryClient}>
              <ChatPanelStateManager.Provider>
                <DataExplorerStateManager.Provider>
                  {children}
                  <DataExplorerApp
                    urlSearch={EMPTY_EXPLORER_URL_SEARCH}
                    navigate={() => {}}
                  />
                </DataExplorerStateManager.Provider>
              </ChatPanelStateManager.Provider>
            </QueryClientProvider>
          </TestProviders>
        );
      },
    },
  );
}

afterEach(() => {
  cleanup();
});

it("keeps a line chart when a non-chart chat follow-up remaps provisional SQL column IDs to structured IDs", async () => {
  const explorer = _renderExplorer();

  // First chat turn: unmapped SQL (provisional column IDs) as a line chart.
  act(() => {
    explorer.result.current[1].setRawSql(WEEKLY_SQL);
    explorer.result.current[1].prepareVizForChatQuery("line");
  });
  await waitFor(() => {
    expect(explorer.result.current[0].vizConfig.vizType).toBe("line");
    expect(explorer.result.current[0].pendingChatViz).toBeUndefined();
  });

  // Follow-up chat turn without `chart` whose SQL maps to structured columns.
  const dataset = Model.make("Dataset", {
    id: "ds-weekly" as Dataset.Id,
    name: "weekly_cases",
  }) as Dataset.T;
  const weekColumn = QueryColumn.makeFromDatasetColumn(
    _makeDatasetColumn({ name: "week", dataType: "date" }),
  );
  const casesColumn = QueryColumn.makeFromDatasetColumn(
    _makeDatasetColumn({ name: "cases", dataType: "bigint" }),
  );
  const mappedQuery = {
    ...StructuredQuery.makeEmpty(),
    dataSource: dataset,
    queryColumns: [weekColumn, casesColumn],
    sourceColumns: [weekColumn, casesColumn],
  };

  act(() => {
    explorer.result.current[1].setRawSql(WEEKLY_FILTERED_SQL);
    explorer.result.current[1].applySqlMapping({
      query: mappedQuery,
      isFullyMapped: true,
      unmappedReasons: [],
    });
    explorer.result.current[1].prepareVizForChatQuery(undefined);
  });

  await waitFor(() => {
    expect(explorer.result.current[0].pendingChatViz).toBeUndefined();
  });
  expect(explorer.result.current[0].vizConfig).toMatchObject({
    vizType: "line",
    xAxisKey: weekColumn.id,
    series: [{ key: casesColumn.id }],
  });
});

it("falls back to table when a non-chart chat follow-up returns incompatible columns", async () => {
  const explorer = _renderExplorer();

  act(() => {
    explorer.result.current[1].setRawSql(WEEKLY_SQL);
    explorer.result.current[1].prepareVizForChatQuery("line");
  });
  await waitFor(() => {
    expect(explorer.result.current[0].vizConfig.vizType).toBe("line");
    expect(explorer.result.current[0].pendingChatViz).toBeUndefined();
  });

  act(() => {
    explorer.result.current[1].setRawSql(DUPLICATES_SQL);
    explorer.result.current[1].prepareVizForChatQuery(undefined);
  });

  await waitFor(() => {
    expect(explorer.result.current[0].vizConfig.vizType).toBe("table");
    expect(explorer.result.current[0].pendingChatViz).toBeUndefined();
  });
});

it("settles pendingChatViz when chat re-runs identical cached SQL with a chart request", async () => {
  const explorer = _renderExplorer();

  act(() => {
    explorer.result.current[1].setRawSql(WEEKLY_SQL);
    explorer.result.current[1].prepareVizForChatQuery(undefined);
  });
  await waitFor(() => {
    expect(explorer.result.current[0].lastResultColumns).toHaveLength(2);
    expect(explorer.result.current[0].pendingChatViz).toBeUndefined();
  });

  act(() => {
    explorer.result.current[1].setRawSql(WEEKLY_SQL);
    explorer.result.current[1].prepareVizForChatQuery("line");
  });

  await waitFor(() => {
    expect(explorer.result.current[0].pendingChatViz).toBeUndefined();
  });
  expect(explorer.result.current[0].vizConfig).toMatchObject({
    vizType: "line",
    xAxisKey: expect.any(String),
    series: [{ key: expect.any(String) }],
  });
});
