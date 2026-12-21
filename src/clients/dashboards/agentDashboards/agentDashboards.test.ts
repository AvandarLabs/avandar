import { afterEach, describe, expect, it, vi } from "vitest";
import {
  appendBlockToDashboard,
  canEditDashboard,
  canEditWorkspaceDashboard,
  loadWorkspaceDashboardCandidates,
} from "@/clients/dashboards/agentDashboards/agentDashboards";
import type { Workspace } from "$/models/Workspace/Workspace";

const {
  getAllMock,
  getByIdMock,
  canAccessMock,
  updateIfUnchangedMock,
  prepareDocumentMock,
  invalidateMock,
  readChatMapMock,
} = vi.hoisted(() => {
  return {
    getAllMock: vi.fn(),
    getByIdMock: vi.fn(),
    canAccessMock: vi.fn(),
    updateIfUnchangedMock: vi.fn(),
    prepareDocumentMock: vi.fn(),
    invalidateMock: vi.fn(),
    readChatMapMock: vi.fn(),
  };
});

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getAll: getAllMock,
      getById: getByIdMock,
      QueryKeys: {
        getAll: () => {
          return ["dashboards", "getAll"];
        },
        getById: ({ id }: { id: string }) => {
          return ["dashboards", "getById", id];
        },
      },
    },
  };
});
vi.mock("@/clients/UserClient", () => {
  return { UserClient: { canAccessResource: canAccessMock } };
});
vi.mock("@/clients/dashboards/updateDashboardRowIfUnchanged", () => {
  return { updateDashboardRowIfUnchanged: updateIfUnchangedMock };
});
vi.mock(
  "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation",
  () => {
    return {
      DashboardColumnBindingPreparation: {
        prepareDocument: prepareDocumentMock,
      },
    };
  },
);
vi.mock("@/config/AvaQueryClient", () => {
  return { AvaQueryClient: { invalidateQueries: invalidateMock } };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {};
      },
    },
  };
});

const DASHBOARD = {
  id: "d-1",
  workspaceId: "ws-1",
  name: "COVID 2022",
  updatedAt: "2026-11-10T10:00:00Z",
  config: { root: { props: { title: "COVID 2022" } }, content: [] },
};
const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const MAP_BLOCK = { kind: "Map", mapId: M1 } as const;
const HEADING = { kind: "HeadingBlock", text: "Deaths" } as const;
const APPEND_OPTIONS = {
  workspaceId: "ws-1" as Workspace.Id,
  dashboardId: "d-1",
  block: HEADING,
} as const;

function _givenEditableDashboard(): void {
  canAccessMock.mockResolvedValue(true);
  getByIdMock.mockResolvedValue(DASHBOARD);
  prepareDocumentMock.mockImplementation(async ({ data }) => {
    return data;
  });
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("loadWorkspaceDashboardCandidates", () => {
  it("lists the workspace's dashboards with chart counts", async () => {
    getAllMock.mockResolvedValue([DASHBOARD]);

    await expect(loadWorkspaceDashboardCandidates("ws-1")).resolves.toEqual([
      {
        id: "d-1",
        name: "COVID 2022",
        chartCount: 0,
        updatedAt: "2026-11-10T10:00:00Z",
      },
    ]);
    expect(getAllMock).toHaveBeenCalledWith({
      where: { workspace_id: { eq: "ws-1" } },
    });
  });
});

describe("canEditDashboard", () => {
  it("asks for the editor role on the dashboard", async () => {
    canAccessMock.mockResolvedValue(true);

    await expect(canEditDashboard("d-1")).resolves.toBe(true);
    expect(canAccessMock).toHaveBeenCalledWith({
      resourceType: "dashboard",
      resourceId: "d-1",
      minRole: "editor",
    });
  });
});

describe("appendBlockToDashboard", () => {
  it("appends the block, prepares bindings, and saves if unchanged", async () => {
    _givenEditableDashboard();
    updateIfUnchangedMock.mockResolvedValue({ id: "d-1" });

    await expect(appendBlockToDashboard(APPEND_OPTIONS)).resolves.toEqual({
      kind: "saved",
    });
    const preparedCall = prepareDocumentMock.mock.calls[0]![0];
    expect(preparedCall.data.content).toHaveLength(1);
    expect(preparedCall.data.content[0].type).toBe("HeadingBlock");
    expect(preparedCall.auth).toEqual({
      auth: "workspace",
      workspaceId: "ws-1",
    });
    expect(invalidateMock).toHaveBeenCalled();
  });

  it("reads again and retries once when the row changed", async () => {
    _givenEditableDashboard();
    updateIfUnchangedMock
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ id: "d-1" });

    await expect(appendBlockToDashboard(APPEND_OPTIONS)).resolves.toEqual({
      kind: "saved",
    });
    expect(getByIdMock).toHaveBeenCalledTimes(2);
  });

  it("gives up as stale after the retry", async () => {
    _givenEditableDashboard();
    updateIfUnchangedMock.mockResolvedValue(undefined);

    await expect(appendBlockToDashboard(APPEND_OPTIONS)).resolves.toEqual({
      kind: "stale",
    });
  });

  it("is unavailable when the user lost edit access or the row is gone", async () => {
    canAccessMock.mockResolvedValue(false);

    await expect(appendBlockToDashboard(APPEND_OPTIONS)).resolves.toEqual({
      kind: "unavailable",
    });

    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue(undefined);

    await expect(appendBlockToDashboard(APPEND_OPTIONS)).resolves.toEqual({
      kind: "unavailable",
    });
  });

  it("reports a failed request as a network failure", async () => {
    canAccessMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(appendBlockToDashboard(APPEND_OPTIONS)).resolves.toEqual({
      kind: "failed",
    });
  });

  it("rejects a closed dashboard belonging to another workspace", async () => {
    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue({ ...DASHBOARD, workspaceId: "ws-other" });

    await expect(appendBlockToDashboard(APPEND_OPTIONS)).resolves.toEqual({
      kind: "unavailable",
    });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("rechecks map access before each optimistic write and distinguishes revoked from transport errors", async () => {
    _givenEditableDashboard();
    readChatMapMock
      .mockResolvedValueOnce({ kind: "ready", map: { id: M1, name: "Origins" } })
      .mockResolvedValueOnce({ kind: "unavailable" });
    updateIfUnchangedMock.mockResolvedValueOnce(undefined);

    const revoked = await appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
    });

    expect(updateIfUnchangedMock).toHaveBeenCalledTimes(1);
    expect(readChatMapMock).toHaveBeenCalledTimes(2);
    expect(revoked).toEqual({ kind: "map_unavailable" });

    readChatMapMock.mockResolvedValueOnce({ kind: "network_error" });
    const transport = await appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
    });
    expect(transport).toEqual({ kind: "failed" });
  });

  it("returns stale without writing when isCurrent turns false before a Map write", async () => {
    _givenEditableDashboard();
    let current = true;
    readChatMapMock.mockImplementationOnce(async () => {
      current = false;
      return { kind: "ready", map: { id: M1, name: "Origins" } };
    });

    const result = await appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
      isCurrent: () => {
        return current;
      },
    });

    expect(result).toEqual({ kind: "stale" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("verifies workspace ownership alongside edit permission in canEditWorkspaceDashboard", async () => {
    canAccessMock.mockResolvedValue(true);
    getAllMock.mockResolvedValueOnce([DASHBOARD]);
    await expect(
      canEditWorkspaceDashboard({ workspaceId: "ws-1", dashboardId: "d-1" }),
    ).resolves.toBe(true);

    getAllMock.mockResolvedValueOnce([]);
    await expect(
      canEditWorkspaceDashboard({ workspaceId: "ws-1", dashboardId: "d-1" }),
    ).resolves.toBe(false);
  });

  it("assigns a stable per-card Map block ID, deduplicates retries and conflicts, allows distinct cards, and rejects invalid/colliding IDs", async () => {
    _givenEditableDashboard();
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    updateIfUnchangedMock.mockResolvedValue({ id: "d-1" });

    const saved = await appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
      cardId: "card-1",
    });
    expect(saved).toEqual({ kind: "saved" });
    const firstItem = prepareDocumentMock.mock.calls[0]![0].data.content[0];
    expect(firstItem.props.id).toBe("Map-card-card-1");

    // Lost-response Retry: dashboard already holds this card's Map block.
    updateIfUnchangedMock.mockClear();
    getByIdMock.mockResolvedValueOnce({
      ...DASHBOARD,
      config: {
        ...DASHBOARD.config,
        content: [{ type: "Map", props: { id: "Map-card-card-1", mapId: M1 } }],
      },
    });
    const retried = await appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
      cardId: "card-1",
    });
    expect(retried).toEqual({ kind: "saved" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();

    // Conflict retry: competing confirmation wrote card-1 between attempts.
    getByIdMock
      .mockResolvedValueOnce(DASHBOARD)
      .mockResolvedValueOnce({
        ...DASHBOARD,
        config: {
          ...DASHBOARD.config,
          content: [
            { type: "Map", props: { id: "Map-card-card-1", mapId: M1 } },
          ],
        },
      });
    updateIfUnchangedMock.mockResolvedValueOnce(undefined);
    const raced = await appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
      cardId: "card-1",
    });
    expect(raced).toEqual({ kind: "saved" });
    expect(updateIfUnchangedMock).toHaveBeenCalledTimes(1);

    // Distinct card for the same map still appends cleanly.
    prepareDocumentMock.mockClear();
    updateIfUnchangedMock.mockResolvedValueOnce({ id: "d-1" });
    getByIdMock.mockResolvedValueOnce({
      ...DASHBOARD,
      config: {
        ...DASHBOARD.config,
        content: [{ type: "Map", props: { id: "Map-card-card-1", mapId: M1 } }],
      },
    });
    const secondCard = await appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
      cardId: "card-2",
    });
    expect(secondCard).toEqual({ kind: "saved" });
    expect(prepareDocumentMock.mock.calls[0]![0].data.content).toHaveLength(2);
    expect(prepareDocumentMock.mock.calls[0]![0].data.content[1].props.id).toBe(
      "Map-card-card-2",
    );

    // Collision or invalid cardId fails closed without writing.
    updateIfUnchangedMock.mockClear();
    getByIdMock.mockResolvedValueOnce({
      ...DASHBOARD,
      config: {
        ...DASHBOARD.config,
        content: [
          {
            type: "Map",
            props: {
              id: "Map-card-card-1",
              mapId: "bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb",
            },
          },
        ],
      },
    });
    await expect(
      appendBlockToDashboard({
        workspaceId: "ws-1" as Workspace.Id,
        dashboardId: "d-1",
        block: MAP_BLOCK,
        cardId: "card-1",
      }),
    ).resolves.toEqual({ kind: "unavailable" });
    await expect(
      appendBlockToDashboard({
        workspaceId: "ws-1" as Workspace.Id,
        dashboardId: "d-1",
        block: MAP_BLOCK,
        cardId: "   ",
      }),
    ).resolves.toEqual({ kind: "unavailable" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });
});
