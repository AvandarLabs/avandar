import { where } from "@avandar/utils";
import { expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { act, screen, waitFor } from "@/test-utils";
import { mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import {
  AUTHOR_TITLE,
  DATASETS,
  DRAWING,
  LAYERS,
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
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

it("draws each reader grant from its checked virtual SQL even when only a nested definition changes", async ({
  onTestFinished,
}) => {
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
  const child = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  const root = makeDefinition({ rawSql: `SELECT * FROM "${child.id}"` });
  const first = makeDefinition({
    datasetId: child.id,
    rawSql: "SELECT 1 AS lat, 2 AS lon",
  });
  const second = { ...first, rawSql: "SELECT 3 AS lat, 4 AS lon" };
  const stale = [makeDefinition({ rawSql: "SELECT 5 AS lat, 6 AS lon" })];
  const sharedKey = VirtualDatasetClient.QueryKeys.getAll(
    where("dataset_id", "in", [VIRTUAL.id]),
  );
  AvaQueryClient.setQueryData(sharedKey, stale);
  mock.user = { id: uuid<User.Id>() };
  mock.getMember.mockResolvedValue(mock.user.id);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [LAYERS[0]!] },
  });
  mock.getDatasets.mockImplementation(
    async ({ where: filters }: { where: { id?: { in: Dataset.Id[] } } }) => {
      return [VIRTUAL, child].filter(({ id }) => {
        return !filters.id || filters.id.in.includes(id);
      });
    },
  );
  serveDefinitions([root, first]);
  mock.getTableNames.mockResolvedValue([]);
  mock.runQuery.mockImplementation(WorkspaceQuerySession.runQuery);
  const pointQuery = vi.fn();
  const { getDataSql } = mockPointLayerQueries({
    runSpatialQueryMock: pointQuery,
    mappableRowCount: 1,
  });
  const executed: string[] = [];
  mock.runRawQuery.mockImplementation(
    async (rawSql: string, options: { returnType?: string }) => {
      if (options.returnType === "parquet") {
        executed.push(rawSql);
        return new Blob([rawSql]);
      }
      return pointQuery({ rawSql });
    },
  );

  const layerQueries = () => {
    return client.getQueryCache().findAll({
      queryKey: [WORKSPACE_ID, "mapLayerData"],
    });
  };
  const { container } = renderWithQueries({
    ui: makeReader({ mode: "read" })(),
    client,
  });
  await waitFor(() => {
    expect(
      layerQueries().map((query) => {
        return query.state.error;
      }),
    ).toEqual([null]);
    expect(getDataSql()).toHaveLength(1);
  });
  expect(executed).toEqual([
    first.rawSql,
    root.rawSql,
    first.rawSql,
    root.rawSql,
  ]);
  const originalKey = layerQueries()[0]!.queryKey;
  expect(JSON.stringify(originalKey)).not.toContain(first.rawSql);
  expect(container.innerHTML).not.toContain(first.rawSql);

  // Keep the old layer result warm despite the unchanged map and root SQL.
  mock.getTableNames.mockResolvedValue([VIRTUAL.id, child.id]);
  serveDefinitions([root, second]);
  executed.length = 0;
  await act(async () => {
    await client.invalidateQueries({
      queryKey: VirtualDatasetClient.QueryKeys.getAll(
        where("workspace_id", "eq", WORKSPACE_ID),
      ),
    });
  });
  await waitFor(() => {
    expect(getDataSql()).toHaveLength(2);
  });
  expect(executed).toEqual([
    second.rawSql,
    root.rawSql,
    second.rawSql,
    root.rawSql,
  ]);
  const active = layerQueries().find((query) => {
    return query.isActive();
  });
  expect(active?.queryKey).not.toEqual(originalKey);
  expect(active?.meta?.persist).toBe(false);
  expect(mock.getDefinitions).toHaveBeenCalledTimes(4);
  expect(AvaQueryClient.getQueryData(sharedKey)).toEqual(stale);
  expect(
    AvaQueryClient.getQueryCache()
      .getAll()
      .map((query) => {
        return query.queryKey;
      }),
  ).toEqual([sharedKey]);
  expect(mock.storeRelation).not.toHaveBeenCalled();
  expect(
    QueryableRelationColumns.isStale({
      datasetId: VIRTUAL.id,
      now: Date.now(),
    }),
  ).toBe(true);
});

it.each([
  "account",
  "workspace",
  "unverified source",
  "revoked access",
  "missing definition",
] as const)(
  "stops the reader before virtual execution after a change of %s",
  async (change) => {
    AvaQueryClient.clear();
    QueryableRelationColumns.clear();
    await mockWithRealMapRendering();
    const { WorkspaceQuerySession } = await vi.importActual<
      typeof import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession")
    >("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
    const other = { ...VIRTUAL, id: uuid<Dataset.Id>() };
    mock.user = { id: uuid<User.Id>() };
    mock.getMember.mockResolvedValue(
      change === "account" ? uuid<User.Id>() : mock.user.id,
    );
    mock.getMap.mockResolvedValue({
      ...LIVE_MAP,
      config: { ...LIVE_MAP.config, layers: [LAYERS[0]!] },
    });
    mock.getDatasets.mockResolvedValue([VIRTUAL, other]);
    serveDefinitions([makeDefinition({ rawSql: "SELECT 1 AS lat, 2 AS lon" })]);
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    renderWithQueries({ ui: makeReader({ mode: "print" })() });
    await waitFor(() => {
      expect(getDataSql()).toHaveLength(1);
    });
    if (change === "revoked access") {
      mock.getDatasets.mockResolvedValue([other]);
    }
    const [query] = mock.runQuery.mock.calls[0]!;
    const snapshot = query.virtualDatasetSnapshot;
    const result = WorkspaceQuerySession.runQuery({
      ...query,
      virtualDatasetSnapshot:
        change === "missing definition"
          ? { ...snapshot, definitionsById: new Map() }
          : snapshot,
      workspaceId: change === "workspace" ? uuid<Workspace.Id>() : WORKSPACE_ID,
      rawSql: `SELECT * FROM "${change === "unverified source" ? other.id : VIRTUAL.id}"`,
    });
    if (change === "account" || change === "workspace") {
      await expect(result).rejects.toBeInstanceOf(
        WorkspaceMembershipDeniedError,
      );
      await expect(result).rejects.toHaveProperty(
        "code",
        change === "account" ? "principal-mismatch" : "workspace-mismatch",
      );
    } else {
      await expect(result).rejects.toThrow(
        change === "missing definition"
          ? "outside the verified snapshot"
          : "Cannot query relation",
      );
    }
    expect(mock.getMember).toHaveBeenCalledOnce();
    expect(mock.getDefinitions).toHaveBeenCalledOnce();
    expect(mock.runRawQuery).not.toHaveBeenCalled();
  },
);

it("clears the open popup only when a checked virtual source changes", async () => {
  await mockWithRealMapRendering();
  const client = makeQueryClient();
  const child = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  const root = makeDefinition({ rawSql: `SELECT * FROM "${child.id}"` });
  const original = makeDefinition({
    datasetId: child.id,
    rawSql: "SELECT 1 AS lat, 2 AS lon",
  });
  mock.getDatasets.mockResolvedValue([VIRTUAL, DATASETS[1]!, child]);
  serveDefinitions([root, original]);
  mockPointLayerQueries({
    runSpatialQueryMock: mock.runQuery,
    mappableRowCount: 1,
  });
  renderWithQueries({ ui: makeReader({ mode: "read" })(), client });
  await screen.findByRole("region", { name: AUTHOR_TITLE });
  const moved = moveMapAndOpenDetails();
  const recheck = async () => {
    await act(async () => {
      await client.invalidateQueries({
        queryKey: VirtualDatasetClient.QueryKeys.getAll(
          where("workspace_id", "eq", WORKSPACE_ID),
        ),
      });
    });
    await screen.findByRole("region", { name: AUTHOR_TITLE });
  };
  await recheck();
  expect(screen.getByText("Clinic A")).toBeVisible();
  serveDefinitions([
    root,
    { ...original, rawSql: "SELECT 3 AS lat, 4 AS lon" },
  ]);
  await recheck();
  expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
  expect(mock.canvas.mock.lastCall![0].view).toEqual(moved);
  expect(
    screen.getByRole("button", { name: "Collapse the legend" }),
  ).toBeVisible();
});

it("checks only reachable virtual definitions and accepts a shared virtual source", async () => {
  const other = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  const child = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  const leaf = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  mock.getDatasets.mockResolvedValue([
    VIRTUAL,
    DATASETS[1]!,
    leaf,
    child,
    other,
  ]);
  serveDefinitions([
    makeDefinition({
      rawSql: `SELECT * FROM "${child.id}" JOIN "${leaf.id}" USING (lat)`,
    }),
    makeDefinition({
      datasetId: child.id,
      rawSql: `SELECT * FROM "${leaf.id}"`,
    }),
    makeDefinition({
      datasetId: leaf.id,
      rawSql: "SELECT 1 AS lat, 2 AS lon",
    }),
    makeDefinition({ datasetId: other.id, rawSql: "SELECT * FROM missing" }),
  ]);
  renderWithQueries({ ui: makeReader({ mode: "print" })() });
  expect(
    await screen.findByRole("region", { name: AUTHOR_TITLE }),
  ).toContainElement(screen.getByRole("region", DRAWING));
  expect(
    mock.getDefinitions.mock.calls.map(([filters]) => {
      return filters.where;
    }),
  ).toEqual([
    { workspace_id: { eq: WORKSPACE_ID }, dataset_id: { in: [VIRTUAL.id] } },
    {
      workspace_id: { eq: WORKSPACE_ID },
      dataset_id: { in: [child.id, leaf.id] },
    },
  ]);
  expect(mock.getAttributes).not.toHaveBeenCalled();
});

await vi.hoisted(async () => {
  await import("./readerGadget.testMocks");
});
