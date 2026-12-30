import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { renderHook, TestProviders } from "@/test-utils";
import { invalidateMapRowQueries } from "@/views/GisApp/invalidateMapRowQueries/invalidateMapRowQueries";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryColumn as QueryColumnModel } from "$/models/queries/QueryColumn/QueryColumn";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { ReactNode } from "react";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

vi.mock("@/views/GisApp/useDuckDbSpatialAvailability", () => {
  return {
    useDuckDbSpatialAvailability: () => {
      return "available";
    },
  };
});

const { useGeometryBindingGuess } =
  await import("@/views/GisApp/panels/LayerInspector/DataSection/useGeometryBindingGuess/useGeometryBindingGuess");

const NOW = "2026-01-01T00:00:00.000Z";

const POINT_ROWS: UnknownRow[] = [{ geom: "POINT (-73.98 40.75)" }];

function _createDataset(): Dataset.T {
  return Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    createdAt: NOW,
    updatedAt: NOW,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: "Districts",
    sourceType: "virtual",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    workspaceId: uuid<Workspace.Id>(),
  });
}

function _createGeomColumn(dataset: Dataset.T): QueryColumnModel.T {
  return QueryColumn.makeFromDatasetColumn(
    Model.make("DatasetColumn", {
      id: uuid<DatasetColumn.Id>(),
      datasetId: dataset.id,
      workspaceId: dataset.workspaceId,
      createdAt: NOW,
      updatedAt: NOW,
      name: "geom",
      originalName: "geom",
      originalDataType: "VARCHAR",
      dataType: "varchar",
      detectedDataType: "VARCHAR",
      description: undefined,
      columnIdx: 0,
    }),
  );
}

const DATA_SOURCE = _createDataset();
const COLUMNS = [_createGeomColumn(DATA_SOURCE)];
const SAMPLE_KEY = ["geometry-binding-sample", DATA_SOURCE, ["geom"]];

/** A client whose cached queries run again only after an invalidation. */
function _createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
  });
}

function _renderGuess(queryClient: QueryClient): {
  current: ReturnType<typeof useGeometryBindingGuess>;
} {
  return renderHook(
    () => {
      return useGeometryBindingGuess({
        dataSource: DATA_SOURCE,
        columns: COLUMNS,
      });
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <TestProviders>
            <QueryClientProvider client={queryClient}>
              {children}
            </QueryClientProvider>
          </TestProviders>
        );
      },
    },
  ).result;
}

describe("useGeometryBindingGuess", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it("withholds a cached sample until its refetch after an invalidation ends", async () => {
    const queryClient = _createQueryClient();
    queryClient.setQueryData(SAMPLE_KEY, { data: POINT_ROWS });
    await invalidateMapRowQueries(queryClient);
    const refetch = Promise.withResolvers<{ data: UnknownRow[] }>();
    runQueryMock.mockReturnValue(refetch.promise);

    const result = _renderGuess(queryClient);

    await waitFor(() => {
      expect(runQueryMock).toHaveBeenCalledOnce();
    });
    expect(result.current).toMatchObject({
      isSettled: false,
      guess: undefined,
      rows: undefined,
    });

    refetch.resolve({
      data: [
        {
          geom: '{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1],[0,0]]]}',
        },
      ],
    });
    await waitFor(() => {
      expect(result.current.isSettled).toBe(true);
    });
    expect(result.current.guess).toMatchObject({
      columnName: "geom",
      encoding: "geojson",
      family: "polygon",
    });
  });

  it("settles without a guess when the refetch of a cached sample fails", async () => {
    const queryClient = _createQueryClient();
    queryClient.setQueryData(SAMPLE_KEY, { data: POINT_ROWS });
    await invalidateMapRowQueries(queryClient);
    runQueryMock.mockRejectedValue(new Error("sample failed"));

    const result = _renderGuess(queryClient);

    await waitFor(() => {
      expect(queryClient.getQueryState(SAMPLE_KEY)?.status).toBe("error");
    });
    await waitFor(() => {
      expect(result.current).toMatchObject({
        isSettled: true,
        guess: undefined,
        rows: undefined,
      });
    });
  });

  it("guesses from the first sample only once it has loaded", async () => {
    const firstSample = Promise.withResolvers<{ data: UnknownRow[] }>();
    runQueryMock.mockReturnValue(firstSample.promise);

    const result = _renderGuess(_createQueryClient());

    await waitFor(() => {
      expect(runQueryMock).toHaveBeenCalledOnce();
    });
    expect(result.current).toMatchObject({
      isSettled: false,
      guess: undefined,
    });

    firstSample.resolve({ data: POINT_ROWS });
    await waitFor(() => {
      expect(result.current.isSettled).toBe(true);
    });
    expect(result.current.guess).toMatchObject({
      columnName: "geom",
      encoding: "wkt",
      family: "point",
    });
  });
});
