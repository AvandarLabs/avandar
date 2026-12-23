/** Tests nested Map card lookup and post-prepare verification. */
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

const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const M2 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const BASE_DASHBOARD = {
  id: "d-1",
  workspaceId: "ws-1",
  name: "Ops",
  updatedAt: "2026-12-21T00:00:00Z",
  config: { root: { props: { title: "Ops" } }, content: [] },
};

afterEach(() => {
  vi.resetAllMocks();
});

describe("appendBlockToDashboard nested Map scan and post-prepare verification", () => {
  it("detects nested already_saved and colliding Map blocks in Card slots and zones", async () => {
    canAccessMock.mockResolvedValue(true);
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    getByIdMock.mockResolvedValueOnce({
      ...BASE_DASHBOARD,
      config: {
        root: { props: { title: "Ops" } },
        content: [
          {
            type: "Card",
            props: {
              id: "card-wrap",
              title: "Group",
              content: [
                { type: "Map", props: { id: "Map-card-c1", mapId: M1 } },
              ],
            },
          },
        ],
      },
    });

    const nestedSaved = await AgentDashboards.appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: { kind: "Map", mapId: M1 },
      cardId: "c1",
    });

    expect(nestedSaved).toEqual({ kind: "saved" });
    expect(prepareDocumentMock).not.toHaveBeenCalled();
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
    expect(readChatMapMock).toHaveBeenCalledTimes(1);

    // Collision nested inside zones rejects without writing.
    getByIdMock.mockResolvedValueOnce({
      ...BASE_DASHBOARD,
      config: {
        root: { props: { title: "Ops" } },
        content: [],
        zones: {
          "section-1:content": [
            { type: "Map", props: { id: "Map-card-c1", mapId: M2 } },
          ],
        },
      },
    });
    const zoneCollision = await AgentDashboards.appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: { kind: "Map", mapId: M1 },
      cardId: "c1",
    });

    expect(zoneCollision).toEqual({ kind: "unavailable" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("returns map_unavailable when map access is revoked during preparation", async () => {
    const callOrder: string[] = [];
    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue(BASE_DASHBOARD);
    prepareDocumentMock.mockImplementationOnce(async ({ data }) => {
      callOrder.push("prepareDocument");
      return data;
    });
    readChatMapMock.mockImplementationOnce(async () => {
      callOrder.push("readChatMap");
      return { kind: "unavailable" };
    });

    const result = await AgentDashboards.appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: { kind: "Map", mapId: M1 },
      cardId: "c1",
    });

    expect(callOrder).toEqual(["prepareDocument", "readChatMap"]);
    expect(result).toEqual({ kind: "map_unavailable" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("returns map_unavailable on an already_saved replay when fresh map access fails", async () => {
    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue({
      ...BASE_DASHBOARD,
      config: {
        root: { props: { title: "Ops" } },
        content: [{ type: "Map", props: { id: "Map-card-c1", mapId: M1 } }],
      },
    });
    readChatMapMock
      .mockResolvedValueOnce({ kind: "unavailable" })
      .mockResolvedValueOnce({ kind: "network_error" });

    const revokedReplay = await AgentDashboards.appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: { kind: "Map", mapId: M1 },
      cardId: "c1",
    });
    const networkReplay = await AgentDashboards.appendBlockToDashboard({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      block: { kind: "Map", mapId: M1 },
      cardId: "c1",
    });

    expect(revokedReplay).toEqual({ kind: "map_unavailable" });
    expect(networkReplay).toEqual({ kind: "failed" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });
});
