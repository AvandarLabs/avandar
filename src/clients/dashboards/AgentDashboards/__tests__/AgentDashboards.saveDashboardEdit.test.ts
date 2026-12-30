import { constant, prop } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { makePendingMapBlockFromMapId } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/makePendingMapBlockFromMapId";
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
const READY_MAP = { kind: "ready", map: { id: M1, name: "Origins" } } as const;
const HEADING_ITEM = {
  type: "HeadingBlock",
  props: { id: "A", text: "A", level: 2, align: "left" },
} as const;
const MAP_EDIT_OPTIONS = {
  workspaceId: "ws-1" as Workspace.Id,
  dashboardId: "d-1",
  edit: {
    kind: "insert",
    item: makePendingMapBlockFromMapId({ mapId: M1, blockId: "Map-card-c1" }),
    placement: { side: "before", anchorId: "A", ordinal: 1 },
  },
  isCurrent: constant(true),
  isEditing: constant(false),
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

describe("saveDashboardEdit", () => {
  it("writes both name and root.props.title together on rename", async () => {
    _givenEditableDashboard();
    updateIfUnchangedMock.mockResolvedValue({ id: "d-1" });

    const result = await AgentDashboards.saveDashboardEdit({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      edit: { kind: "rename", title: "Applications" },
      isCurrent: () => {
        return true;
      },
      isEditing: () => {
        return false;
      },
    });

    expect(result).toEqual({ kind: "saved" });
    const updateArg = updateIfUnchangedMock.mock.calls[0]?.[0]?.dbUpdate;
    expect(updateArg).toMatchObject({
      name: "Applications",
      config: { root: { props: { title: "Applications" } } },
    });
  });

  it("repairs row name even when root.props.title already matches", async () => {
    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue({
      ...DASHBOARD,
      name: "Stale List Name",
      config: { root: { props: { title: "Applications" } }, content: [] },
    });
    updateIfUnchangedMock.mockResolvedValue({ id: "d-1" });

    const result = await AgentDashboards.saveDashboardEdit({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      edit: { kind: "rename", title: "Applications" },
      isCurrent: () => {
        return true;
      },
      isEditing: () => {
        return false;
      },
    });

    expect(result).toEqual({ kind: "saved" });
    expect(updateIfUnchangedMock).toHaveBeenCalledTimes(1);
    expect(updateIfUnchangedMock.mock.calls[0]?.[0]?.dbUpdate).toMatchObject({
      name: "Applications",
    });
  });

  it("redirects to editor without writing if dashboard opens during async binding preparation", async () => {
    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue(DASHBOARD);
    let editing = false;
    prepareDocumentMock.mockImplementation(async ({ data }) => {
      editing = true;
      return data;
    });

    const result = await AgentDashboards.saveDashboardEdit({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      edit: {
        kind: "insert",
        item: {
          type: "HeadingBlock",
          props: { id: "new-1", text: "X", level: 2, align: "left" },
        },
        placement: { edge: "bottom", fallback: false },
      },
      isCurrent: () => {
        return true;
      },
      isEditing: () => {
        return editing;
      },
    });

    expect(result).toEqual({ kind: "editor" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("recomputes placement after conflict and reports fallback when the anchor disappeared", async () => {
    canAccessMock.mockResolvedValue(true);
    prepareDocumentMock.mockImplementation(async ({ data }) => {
      return data;
    });
    getByIdMock
      .mockResolvedValueOnce({
        ...DASHBOARD,
        config: {
          root: { props: { title: "COVID 2022" } },
          content: [
            {
              type: "HeadingBlock",
              props: { id: "A", text: "A", level: 2, align: "left" },
            },
            {
              type: "HeadingBlock",
              props: { id: "B", text: "B", level: 2, align: "left" },
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        ...DASHBOARD,
        config: {
          root: { props: { title: "COVID 2022" } },
          content: [
            {
              type: "HeadingBlock",
              props: { id: "A", text: "A", level: 2, align: "left" },
            },
          ],
        },
      });
    updateIfUnchangedMock
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ id: "d-1" });

    const retryResult = await AgentDashboards.saveDashboardEdit({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      edit: {
        kind: "insert",
        item: {
          type: "HeadingBlock",
          props: { id: "new", text: "New", level: 2, align: "left" },
        },
        placement: { side: "after", anchorId: "B", ordinal: 2 },
      },
      isCurrent: () => {
        return true;
      },
      isEditing: () => {
        return false;
      },
    });

    expect(retryResult).toEqual({ kind: "saved", fallback: true });
    expect(updateIfUnchangedMock).toHaveBeenCalledTimes(2);
    const savedContent =
      updateIfUnchangedMock.mock.calls[1]?.[0]?.dbUpdate?.config?.content ?? [];
    expect(
      savedContent.map((item: { props: { id: string } }) => {
        return item.props.id;
      }),
    ).toEqual(["A", "new"]);
  });

  it("returns editor when the dashboard opens in the editor during the read", async () => {
    _givenEditableDashboard();
    let editing = false;
    getByIdMock.mockImplementationOnce(async () => {
      editing = true;
      return DASHBOARD;
    });

    const result = await AgentDashboards.saveDashboardEdit({
      workspaceId: "ws-1" as Workspace.Id,
      dashboardId: "d-1",
      edit: { kind: "rename", title: "Applications" },
      isCurrent: () => {
        return true;
      },
      isEditing: () => {
        return editing;
      },
    });

    expect(result).toEqual({ kind: "editor" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("places a map once and reports an earlier save of the same block", async () => {
    _givenEditableDashboard();
    readChatMapMock.mockResolvedValue(READY_MAP);
    getByIdMock.mockResolvedValue({
      ...DASHBOARD,
      config: { ...DASHBOARD.config, content: [HEADING_ITEM] },
    });
    updateIfUnchangedMock.mockResolvedValue({ id: "d-1" });

    await expect(
      AgentDashboards.saveDashboardEdit(MAP_EDIT_OPTIONS),
    ).resolves.toEqual({ kind: "saved" });
    const placed: Array<{ props: { id: string } }> =
      prepareDocumentMock.mock.calls[0]![0].data.content;
    expect(placed.map(prop("props.id"))).toEqual(["Map-card-c1", "A"]);

    getByIdMock.mockResolvedValue({
      ...DASHBOARD,
      config: { ...DASHBOARD.config, content: placed },
    });

    await expect(
      AgentDashboards.saveDashboardEdit(MAP_EDIT_OPTIONS),
    ).resolves.toEqual({ kind: "unchanged" });
    expect(updateIfUnchangedMock).toHaveBeenCalledTimes(1);
  });

  it("returns editor when the dashboard opens while map access is checked", async () => {
    _givenEditableDashboard();
    let editing = false;
    readChatMapMock.mockImplementation(async () => {
      editing = true;
      return READY_MAP;
    });

    await expect(
      AgentDashboards.saveDashboardEdit({
        ...MAP_EDIT_OPTIONS,
        isEditing: () => {
          return editing;
        },
      }),
    ).resolves.toEqual({ kind: "editor" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });
});
