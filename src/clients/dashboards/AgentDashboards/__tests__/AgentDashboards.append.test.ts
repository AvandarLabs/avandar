import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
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

describe("appendBlockToDashboard", () => {
  it("saves the prepared block and invalidates the dashboard cache", async () => {
    _givenEditableDashboard();
    updateIfUnchangedMock.mockResolvedValue({ id: "d-1" });

    await expect(
      AgentDashboards.appendBlockToDashboard(APPEND_OPTIONS),
    ).resolves.toEqual({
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

    await expect(
      AgentDashboards.appendBlockToDashboard(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "saved",
    });
    expect(getByIdMock).toHaveBeenCalledTimes(2);
  });

  it("gives up as stale after the retry", async () => {
    _givenEditableDashboard();
    updateIfUnchangedMock.mockResolvedValue(undefined);

    await expect(
      AgentDashboards.appendBlockToDashboard(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "stale",
    });
  });

  it("is unavailable when the user lost edit access or the row is gone", async () => {
    canAccessMock.mockResolvedValue(false);

    await expect(
      AgentDashboards.appendBlockToDashboard(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "unavailable",
    });

    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue(undefined);

    await expect(
      AgentDashboards.appendBlockToDashboard(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "unavailable",
    });
  });

  it("reports a failed request as a network failure", async () => {
    canAccessMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(
      AgentDashboards.appendBlockToDashboard(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "failed",
    });
  });

  it("rejects a closed dashboard belonging to another workspace", async () => {
    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue({ ...DASHBOARD, workspaceId: "ws-other" });

    await expect(
      AgentDashboards.appendBlockToDashboard(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "unavailable",
    });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("returns map_unavailable when a later map recheck finds revoked access", async () => {
    _givenEditableDashboard();
    readChatMapMock
      .mockResolvedValueOnce({
        kind: "ready",
        map: { id: M1, name: "Origins" },
      })
      .mockResolvedValueOnce({ kind: "unavailable" });
    updateIfUnchangedMock.mockResolvedValueOnce(undefined);

    const revoked = await AgentDashboards.appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
    });

    expect(updateIfUnchangedMock).toHaveBeenCalledTimes(1);
    expect(readChatMapMock).toHaveBeenCalledTimes(2);
    expect(revoked).toEqual({ kind: "map_unavailable" });
  });

  it("returns failed when a map recheck hits a transport error", async () => {
    _givenEditableDashboard();
    readChatMapMock.mockResolvedValueOnce({ kind: "network_error" });
    const transport = await AgentDashboards.appendBlockToDashboard({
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

    const result = await AgentDashboards.appendBlockToDashboard({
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

  it("returns true from canEditWorkspaceDashboard only when the dashboard belongs to the workspace", async () => {
    canAccessMock.mockResolvedValue(true);
    getAllMock.mockResolvedValueOnce([DASHBOARD]);
    await expect(
      AgentDashboards.canEditWorkspaceDashboard({
        workspaceId: "ws-1",
        dashboardId: "d-1",
      }),
    ).resolves.toBe(true);

    getAllMock.mockResolvedValueOnce([]);
    await expect(
      AgentDashboards.canEditWorkspaceDashboard({
        workspaceId: "ws-1",
        dashboardId: "d-1",
      }),
    ).resolves.toBe(false);
  });
});
