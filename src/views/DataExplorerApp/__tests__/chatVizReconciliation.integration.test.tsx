import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { TestProviders, act, cleanup, renderHook, waitFor } from "@/test-utils";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { EMPTY_EXPLORER_URL_SEARCH } from "@/views/DataExplorerApp/DataExplorerUrlState";
import { useDataExplorerSession } from "@/views/DataExplorerApp/useDataExplorerSession";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ReactNode } from "react";

const WEEKLY_SQL = 'SELECT "week", "cases" FROM "ds-weekly"';
const WEEKLY_FILTERED_SQL =
  'SELECT "week", "cases" FROM "ds-weekly" WHERE "cases" > 0';
const DUPLICATES_SQL = 'SELECT "record_id", "email" FROM "ds-requests"';

const WEEKLY_COLUMNS: readonly QueryResult.Column[] = [
  { name: "week", dataType: "date" },
  { name: "cases", dataType: "bigint" },
];

// Return the same object for repeated SQL, as a cache hit would.
const QUERY_RESULTS_BY_SQL = new Map(
  [WEEKLY_SQL, WEEKLY_FILTERED_SQL, DUPLICATES_SQL].map((sql) => {
    const isWeekly = sql !== DUPLICATES_SQL;
    return [
      sql,
      {
        id: sql,
        executedSql: sql,
        columns: isWeekly
          ? WEEKLY_COLUMNS
          : [
              { name: "record_id", dataType: "varchar" },
              { name: "email", dataType: "varchar" },
            ],
        data: isWeekly
          ? [{ week: "2024-01-01", cases: 5 }]
          : [{ record_id: "r-1", email: "test@example.com" }],
        numRows: 1,
      },
    ] as const;
  }),
);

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
      const result = QUERY_RESULTS_BY_SQL.get(options.rawSql ?? "");
      return [
        result,
        false,
        { isError: false, isSuccess: result !== undefined },
      ];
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
  const navigate = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(
    () => {
      useDataExplorerSession({
        urlSearch: EMPTY_EXPLORER_URL_SEARCH,
        navigate,
      });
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

it("keeps the line chart when a chat filter maps SQL columns to structured IDs", async () => {
  const explorer = _renderExplorer();

  // First chat turn: unmapped SQL (provisional column IDs) as a line chart.
  act(() => {
    explorer.result.current[1].setRawSql(WEEKLY_SQL);
    explorer.result.current[1].applyChatQueryViz("line");
  });
  await waitFor(() => {
    expect(explorer.result.current[0].vizConfig.vizType).toBe("line");
    expect(explorer.result.current[0].pendingChatQuery).toBeUndefined();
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
    explorer.result.current[1].applyChatQueryViz(undefined);
  });

  await waitFor(() => {
    expect(explorer.result.current[0].pendingChatQuery).toBeUndefined();
  });
  expect(explorer.result.current[0].vizConfig).toMatchObject({
    vizType: "line",
    xAxisKey: weekColumn.id,
    series: [{ key: casesColumn.id }],
  });
});

it("shows a table when a chat follow-up returns incompatible columns", async () => {
  const explorer = _renderExplorer();

  act(() => {
    explorer.result.current[1].setRawSql(WEEKLY_SQL);
    explorer.result.current[1].applyChatQueryViz("line");
  });
  await waitFor(() => {
    expect(explorer.result.current[0].vizConfig.vizType).toBe("line");
    expect(explorer.result.current[0].pendingChatQuery).toBeUndefined();
  });

  act(() => {
    explorer.result.current[1].setRawSql(DUPLICATES_SQL);
    explorer.result.current[1].applyChatQueryViz(undefined);
  });

  await waitFor(() => {
    expect(explorer.result.current[0].vizConfig.vizType).toBe("table");
    expect(explorer.result.current[0].pendingChatQuery).toBeUndefined();
  });
});

it("binds a requested chart when chat repeats cached SQL", async () => {
  const explorer = _renderExplorer();

  act(() => {
    explorer.result.current[1].setRawSql(WEEKLY_SQL);
    explorer.result.current[1].applyChatQueryViz("line");
  });
  await waitFor(() => {
    expect(explorer.result.current[0].lastResultColumns).toHaveLength(2);
    expect(explorer.result.current[0].pendingChatQuery).toBeUndefined();
  });

  act(() => {
    explorer.result.current[1].setRawSql(WEEKLY_SQL);
    explorer.result.current[1].applyChatQueryViz("line");
  });

  await waitFor(() => {
    expect(explorer.result.current[0].pendingChatQuery).toBeUndefined();
  });
  expect(explorer.result.current[0].vizConfig).toMatchObject({
    vizType: "line",
    xAxisKey: expect.any(String),
    series: [{ key: expect.any(String) }],
  });
});
