import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";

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
afterEach(() => {
  vi.resetAllMocks();
});

describe("loadWorkspaceDashboardCandidates", () => {
  it("lists the workspace's dashboards with chart counts", async () => {
    getAllMock.mockResolvedValue([DASHBOARD]);

    await expect(
      AgentDashboards.loadWorkspaceDashboardCandidates("ws-1"),
    ).resolves.toEqual([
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
  it("resolves true when the user can edit the dashboard", async () => {
    canAccessMock.mockResolvedValue(true);

    await expect(AgentDashboards.canEditDashboard("d-1")).resolves.toBe(true);
    expect(canAccessMock).toHaveBeenCalledWith({
      resourceType: "dashboard",
      resourceId: "d-1",
      minRole: "editor",
    });
  });
});
