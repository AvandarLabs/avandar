import { where } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { act, screen, waitFor } from "@/test-utils";
import { mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  AUTHOR_TITLE,
  DATASETS,
  DATASET_QUERY_KEY,
  DRAWING,
  LIVE_MAP,
  VIRTUAL,
  WORKSPACE_ID,
  makeDefinition,
  makeQueryClient,
  makeReader,
  moveMapAndOpenDetails,
  renderWithQueries,
  serveDefinitions,
  mockWithRealMapRendering,
} from "./readerGadget.testFixtures";
import { mock } from "./readerGadget.testMocks";
import type { User } from "$/models/User/User";

it.for(["lease", "relation", "nested query", "parent cancellation"] as const)(
  "Layer query at the %s boundary. A reader's map is drawn only after every dataset in it has been checked.",
  async (pause, { onTestFinished }) => {
    await mockWithRealMapRendering();
    const { WorkspaceQuerySession } = await vi.importActual<
      typeof import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession")
    >("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
    const client = makeQueryClient();
    const release = Promise.withResolvers<void>();
    const blocker =
      pause === "lease"
        ? DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
            datasetIds: [VIRTUAL.id],
            operation: () => {
              return release.promise;
            },
          })
        : undefined;
    const leases = vi.spyOn(
      DatasetDuckDbCoordinator,
      "runCoordinatedDatasetDuckDbOperation",
    );
    onTestFinished(async () => {
      release.resolve();
      await blocker;
      leases.mockRestore();
      client.clear();
      AvaQueryClient.clear();
      QueryableRelationColumns.clear();
    });

    mock.user = { id: uuid<User.Id>() };
    mock.getMember.mockResolvedValue(mock.user.id);
    const other = { ...DATASETS[1]!, workspaceId: WORKSPACE_ID };
    mock.getDatasets.mockResolvedValue([VIRTUAL, other]);
    serveDefinitions([makeDefinition({ rawSql: "SELECT 1 AS lat, 2 AS lon" })]);
    mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    renderWithQueries({ ui: makeReader({ mode: "read" })(), client });
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const virtualDatasetSnapshot =
      mock.runQuery.mock.calls[0]![0].virtualDatasetSnapshot;
    const grant = { workspaceId: WORKSPACE_ID, virtualDatasetSnapshot };
    mock.getColumns.mockClear();
    mock.getTableNames.mockResolvedValue([]);
    if (pause === "relation") {
      mock.getColumns.mockImplementationOnce(async () => {
        await release.promise;
        return [];
      });
    }
    mock.runRawQuery.mockImplementation(async () => {
      await release.promise;
      return new Blob();
    });
    // The two requests have independent lifetimes and share only the grant.
    const parent = new AbortController();
    const queued = WorkspaceQuerySession.runQuery({
      ...grant,
      signal: parent.signal,
      rawSql: `SELECT * FROM "${VIRTUAL.id}"`,
    });
    await waitFor(() => {
      if (pause === "lease") {
        expect(leases).toHaveBeenCalledOnce();
      } else if (pause === "relation") {
        expect(mock.getColumns).toHaveBeenCalled();
      } else {
        expect(mock.runRawQuery).toHaveBeenCalledOnce();
      }
    });
    if (pause === "parent cancellation") {
      parent.abort();
    } else {
      mock.getDatasets.mockResolvedValue([VIRTUAL]);
      await expect(
        WorkspaceQuerySession.runQuery({
          ...grant,
          rawSql: `SELECT * FROM "${other.id}"`,
        }),
      ).rejects.toThrow(WorkspaceRelationsDeniedError);
    }

    release.resolve();
    const [result] = await Promise.allSettled([queued]);
    if (pause === "lease") {
      expect(mock.getColumns).not.toHaveBeenCalled();
    }
    if (pause === "nested query" || pause === "parent cancellation") {
      expect(mock.runRawQuery).toHaveBeenCalledOnce();
      expect(mock.runRawQuery.mock.calls[0]![1].signal?.aborted).toBe(true);
    } else {
      expect(mock.runRawQuery).not.toHaveBeenCalled();
    }
    if (pause === "parent cancellation") {
      expect(result).toMatchObject({
        status: "rejected",
        reason: { name: "AbortError" },
      });
      await expect(
        WorkspaceQuerySession.runQuery({
          ...grant,
          rawSql: `SELECT * FROM "${VIRTUAL.id}"`,
          returnType: "parquet",
        }),
      ).resolves.toBeInstanceOf(Blob);
    } else {
      expect(result).toMatchObject({
        status: "rejected",
        reason: expect.any(WorkspaceRelationsDeniedError),
      });
    }
  },
);

it.for(["revoked", "of a different source type"] as const)(
  "Zoom with dataset %s. A reader's map is drawn only after every dataset in it has been checked.",
  async (change, { onTestFinished }) => {
    await mockWithRealMapRendering();
    const { WorkspaceQuerySession } = await vi.importActual<
      typeof import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession")
    >("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
    const client = makeQueryClient();
    onTestFinished(() => {
      client.clear();
      AvaQueryClient.clear();
      QueryableRelationColumns.clear();
    });
    const both = DATASETS.map((dataset) => {
      return {
        ...dataset,
        workspaceId: WORKSPACE_ID,
        sourceType: "virtual" as const,
      };
    });
    mock.user = { id: uuid<User.Id>() };
    mock.getMember.mockResolvedValue(mock.user.id);
    mock.getDatasets.mockResolvedValue(both);
    serveDefinitions(
      both.map(({ id }) => {
        return makeDefinition({
          datasetId: id,
          rawSql: "SELECT 1 AS lat, 2 AS lon",
        });
      }),
    );
    mock.getTableNames.mockResolvedValue([]);
    mock.runQuery.mockImplementation(WorkspaceQuerySession.runQuery);
    const pointQuery = vi.fn();
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock: pointQuery,
      mappableRowCount: 1,
    });
    mock.runRawQuery.mockImplementation(
      async (rawSql: string, options: { returnType?: string }) => {
        return options.returnType === "parquet"
          ? new Blob([rawSql])
          : pointQuery({ rawSql });
      },
    );

    const { container } = renderWithQueries({
      ui: makeReader({ mode: "read" })(),
      client,
    });
    await waitFor(() => {
      expect(getDataSql()).toHaveLength(2);
    });
    const moved = moveMapAndOpenDetails();
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });

    mock.getDatasets.mockResolvedValue(
      change === "revoked"
        ? [both[0]]
        : [both[0], { ...DATASETS[1]!, workspaceId: WORKSPACE_ID }],
    );
    mock.runRawQuery.mockClear();
    mock.runQuery.mockClear();
    act(() => {
      mock.canvas.mock.lastCall![0].onViewChange?.({ ...moved, zoom: 14 });
    });
    await waitFor(() => {
      expect(mock.runQuery).toHaveBeenCalled();
      expect(client.isFetching()).toBe(0);
    });
    expect(mock.runRawQuery).not.toHaveBeenCalled();
    await screen.findByRole("region", { name: "Not available" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
    expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();

    mock.getDatasets.mockResolvedValue(both);
    await act(async () => {
      await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
    });
    expect(
      await screen.findByRole("region", { name: AUTHOR_TITLE }),
    ).toContainElement(screen.getByRole("region", DRAWING));
    await waitFor(() => {
      expect(mock.runRawQuery).toHaveBeenCalled();
      expect(client.isFetching()).toBe(0);
    });
    expect(mock.canvas.mock.lastCall![0].view).toEqual(LIVE_MAP.config.view);
    expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Expand the legend" }),
    ).toBeVisible();
  },
);

it.each(["obsolete denial", "ordinary layer error"] as const)(
  "Layer query with an %s. A reader's map is drawn only after every dataset in it has been checked.",
  async (failure) => {
    await mockWithRealMapRendering();
    const client = makeQueryClient();
    mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    renderWithQueries({ ui: makeReader({ mode: "read" })(), client });
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    const moved = moveMapAndOpenDetails();
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const pending = Promise.withResolvers<never>();
    mock.runQuery.mockClear();
    mock.runQuery.mockReturnValueOnce(pending.promise);
    act(() => {
      mock.canvas.mock.lastCall![0].onViewChange?.({ ...moved, zoom: 14 });
    });
    await waitFor(() => {
      expect(mock.runQuery).toHaveBeenCalled();
    });
    if (failure === "obsolete denial") {
      const previousGrant =
        mock.runQuery.mock.calls[0]![0].virtualDatasetSnapshot.grantId;
      await act(async () => {
        await client.invalidateQueries({
          queryKey: VirtualDatasetClient.QueryKeys.getAll(
            where("workspace_id", "eq", WORKSPACE_ID),
          ),
        });
      });
      await waitFor(() => {
        expect(
          mock.runQuery.mock.lastCall![0].virtualDatasetSnapshot.grantId,
        ).not.toBe(previousGrant);
      });
    }
    await act(async () => {
      pending.reject(
        failure === "obsolete denial"
          ? new WorkspaceRelationsDeniedError({
              workspaceId: WORKSPACE_ID,
              deniedDatasetIds: [VIRTUAL.id],
            })
          : new Error("Temporary query failure"),
      );
    });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const activeSnapshot =
      mock.runQuery.mock.lastCall![0].virtualDatasetSnapshot;
    expect(activeSnapshot.revocation.signal.aborted).toBe(false);
    expect(screen.getByRole("region", { name: AUTHOR_TITLE })).toBeVisible();
    expect(screen.getByRole("region", DRAWING)).toBeVisible();
    expect(screen.getByText("Clinic A")).toBeVisible();
  },
);

await vi.hoisted(async () => {
  await import("./readerGadget.testMocks");
});
