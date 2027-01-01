import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const { computeColumnSummaryMock, runQueryMock } = vi.hoisted(() => {
  return { computeColumnSummaryMock: vi.fn(), runQueryMock: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase read");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail };
      },
    },
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "44444444-4444-4444-8444-444444444444", slug: "ws-1" };
    },
  };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});
vi.mock("@/clients/datasets/computeColumnSummary", () => {
  return { computeColumnSummary: computeColumnSummaryMock };
});
vi.mock(
  "@/hooks/dataDictionaries/useDatasetColumnCodes/useDatasetColumnCodes",
  () => {
    return {
      useDatasetColumnCodes: () => {
        return { byColumnId: new Map(), byColumnName: new Map() };
      },
    };
  },
);
vi.mock("@/hooks/datasets/useLinkedDatasets/useLinkedDatasets", () => {
  return {
    useLinkedDatasets: () => {
      return { linkedDatasets: [] };
    },
  };
});
vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync",
  () => {
    return { useDatasetCloudSync: vi.fn() };
  },
);

import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { makeCatalogTestDataset } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { refreshLocatedDataset } from "@/lib/datasetLocations/refreshLocatedDataset/refreshLocatedDataset";
import { act, render, screen, TestProviders, waitFor } from "@/test-utils";
import { ColumnSummaryBody } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/ColumnSummaryBody/ColumnSummaryBody";
import { DatasetSummaryView } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/DatasetSummaryView";
import { useDatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import {
  allowDatasetRead,
  LOCATED_ID,
  signIn,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";

const DATASET = makeCatalogTestDataset({
  id: LOCATED_ID,
  workspaceId: WORKSPACE_ID,
});

let queryClient: QueryClient;
let ticket: JobTicket;

function DatasetMetaProbe(): ReactNode {
  return useDatasetMetaData(DATASET).datasetMeta?.rows;
}

function _countRowCountReads(): number {
  return runQueryMock.mock.calls.filter(([{ rawSql }]) => {
    return String(rawSql).includes("COUNT(*)");
  }).length;
}

beforeEach(async () => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  runQueryMock.mockResolvedValue({ data: [{ count: 1n }] });
  computeColumnSummaryMock.mockResolvedValue({
    name: "city",
    type: "text",
    distinctValuesCount: 1,
    emptyValuesCount: 0,
    percentMissingValues: 0,
    mostCommonValue: { count: 1, value: ["a"] },
  });
  vi.spyOn(DatasetColumnClient, "getAll").mockResolvedValue([]);
  LocationReadScope.resetForTest();
  ticket = await signIn();
});

afterEach(() => {
  queryClient.clear();
  vi.restoreAllMocks();
  runQueryMock.mockReset();
  computeColumnSummaryMock.mockReset();
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
  LocationReadScope.resetForTest();
});

describe("a dataset page opened after a refresh that failed", () => {
  it.each([
    {
      reading: "the dataset's row count",
      view: <DatasetMetaProbe />,
      countReads: _countRowCountReads,
    },
    {
      reading: "the summary's column list",
      view: (
        <DatasetSummaryView
          datasetId={LOCATED_ID}
          columnCodesByName={new Map()}
        />
      ),
      countReads: _countRowCountReads,
    },
    {
      reading: "a column's summary",
      view: (
        <ColumnSummaryBody
          datasetId={LOCATED_ID}
          columnName="city"
          dataType="varchar"
          totalRows={1}
        />
      ),
      countReads: () => {
        return computeColumnSummaryMock.mock.calls.length;
      },
    },
  ])("reads $reading again", async ({ view, countReads }) => {
    allowDatasetRead().mockRejectedValueOnce(new Error("unavailable"));
    const page = (
      <TestProviders>
        <QueryClientProvider client={queryClient}>{view}</QueryClientProvider>
      </TestProviders>
    );
    const { unmount } = render(page);
    await waitFor(() => {
      expect(countReads()).toBe(1);
      expect(queryClient.isFetching()).toBe(0);
    });
    unmount();
    const reopened = render(page);
    expect(countReads()).toBe(1);
    reopened.unmount();

    await expect(
      refreshLocatedDataset(queryClient, {
        datasetId: LOCATED_ID,
        workspaceId: WORKSPACE_ID,
        ticket,
      }),
    ).rejects.toThrow("unavailable");
    render(page);

    await waitFor(() => {
      expect(countReads()).toBe(2);
    });
  });
});

describe("a column summary that cannot be read again", () => {
  const FAILED = /Could not summarize this column/;

  function _renderColumnSummary(): () => void {
    const { unmount } = render(
      <TestProviders>
        <QueryClientProvider client={queryClient}>
          <ColumnSummaryBody
            datasetId={LOCATED_ID}
            columnName="city"
            dataType="varchar"
            totalRows={1}
          />
        </QueryClientProvider>
      </TestProviders>,
    );
    return unmount;
  }

  async function _readAgain(): Promise<void> {
    await act(async () => {
      await queryClient.invalidateQueries();
      // The query cache tells its views on the next timer tick.
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
    });
  }

  function _expectHidden(): void {
    expect(screen.getByText(FAILED)).toBeInTheDocument();
    expect(screen.queryByText("1 distinct")).not.toBeInTheDocument();
  }

  it.each([
    { failure: "a 401 refusal", error: { status: 401 } },
    { failure: "a 403 refusal", error: { status: 403 } },
    { failure: "a network failure", error: {} },
  ])("hides it after $failure until a read succeeds", async ({ error }) => {
    const unmount = _renderColumnSummary();
    await screen.findByText("1 distinct");
    computeColumnSummaryMock.mockRejectedValue(
      Object.assign(new Error("refused"), error),
    );

    await _readAgain();
    _expectHidden();
    unmount();
    _renderColumnSummary();
    _expectHidden();

    computeColumnSummaryMock.mockRejectedValue(new Error("unavailable"));
    await _readAgain();
    _expectHidden();

    computeColumnSummaryMock.mockResolvedValue({
      name: "city",
      type: "text",
      distinctValuesCount: 1,
      emptyValuesCount: 0,
      percentMissingValues: 0,
      mostCommonValue: { count: 1, value: ["a"] },
    });
    await _readAgain();

    expect(screen.getByText("1 distinct")).toBeInTheDocument();
    expect(screen.queryByText(FAILED)).not.toBeInTheDocument();
  });

  it("says it failed when it has none", async () => {
    computeColumnSummaryMock.mockRejectedValue(new Error("unavailable"));

    _renderColumnSummary();

    expect(await screen.findByText(FAILED)).toBeInTheDocument();
  });
});
