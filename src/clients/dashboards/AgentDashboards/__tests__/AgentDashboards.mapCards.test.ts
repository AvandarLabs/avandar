import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import type { Workspace } from "$/models/Workspace/Workspace";

const {
  getByIdMock,
  canAccessMock,
  updateIfUnchangedMock,
  prepareDocumentMock,
  invalidateMock,
  readChatMapMock,
} = vi.hoisted(() => {
  return {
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
      getAll: vi.fn(),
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

describe("appendBlockToDashboard Map card ids", () => {
  it("reuses Map-card-<cardId> on the first save", async () => {
    _givenEditableDashboard();
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    updateIfUnchangedMock.mockResolvedValue({ id: "d-1" });

    const saved = await AgentDashboards.appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
      cardId: "card-1",
    });
    expect(saved).toEqual({ kind: "saved" });
    const firstItem = prepareDocumentMock.mock.calls[0]![0].data.content[0];
    expect(firstItem.props.id).toBe("Map-card-card-1");
  });

  it("returns saved without writing again when the card Map block is already present", async () => {
    _givenEditableDashboard();
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    getByIdMock.mockResolvedValueOnce({
      ...DASHBOARD,
      config: {
        ...DASHBOARD.config,
        content: [{ type: "Map", props: { id: "Map-card-card-1", mapId: M1 } }],
      },
    });
    const retried = await AgentDashboards.appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
      cardId: "card-1",
    });
    expect(retried).toEqual({ kind: "saved" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("returns saved after a conflict retry finds the competing card Map block", async () => {
    _givenEditableDashboard();
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    getByIdMock.mockResolvedValueOnce(DASHBOARD).mockResolvedValueOnce({
      ...DASHBOARD,
      config: {
        ...DASHBOARD.config,
        content: [{ type: "Map", props: { id: "Map-card-card-1", mapId: M1 } }],
      },
    });
    updateIfUnchangedMock.mockResolvedValueOnce(undefined);
    const raced = await AgentDashboards.appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: MAP_BLOCK,
      cardId: "card-1",
    });
    expect(raced).toEqual({ kind: "saved" });
    expect(updateIfUnchangedMock).toHaveBeenCalledTimes(1);
  });

  it("appends a distinct Map card id for the same saved map", async () => {
    _givenEditableDashboard();
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    updateIfUnchangedMock.mockResolvedValueOnce({ id: "d-1" });
    getByIdMock.mockResolvedValueOnce({
      ...DASHBOARD,
      config: {
        ...DASHBOARD.config,
        content: [{ type: "Map", props: { id: "Map-card-card-1", mapId: M1 } }],
      },
    });
    const secondCard = await AgentDashboards.appendBlockToDashboard({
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
  });

  it("returns unavailable without writing when the Map card id collides", async () => {
    _givenEditableDashboard();
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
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
      AgentDashboards.appendBlockToDashboard({
        workspaceId: "ws-1" as Workspace.Id,
        dashboardId: "d-1",
        block: MAP_BLOCK,
        cardId: "card-1",
      }),
    ).resolves.toEqual({ kind: "unavailable" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("returns unavailable without writing when the Map card id is invalid", async () => {
    _givenEditableDashboard();
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    await expect(
      AgentDashboards.appendBlockToDashboard({
        workspaceId: "ws-1" as Workspace.Id,
        dashboardId: "d-1",
        block: MAP_BLOCK,
        cardId: "   ",
      }),
    ).resolves.toEqual({ kind: "unavailable" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });
});
