import { prop } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentDataPages } from "@/clients/dataPages/AgentDataPages/AgentDataPages";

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

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return {
    DataPageClient: {
      getAll: getAllMock,
      getById: getByIdMock,
      QueryKeys: {
        getAll: () => {
          return ["data_pages", "getAll"];
        },
        getById: ({ id }: { id: string }) => {
          return ["data_pages", "getById", id];
        },
      },
    },
  };
});
vi.mock("@/clients/UserClient", () => {
  return { UserClient: { canAccessResource: canAccessMock } };
});
vi.mock("@/clients/dataPages/updateDataPageRowIfUnchanged", () => {
  return { updateDataPageRowIfUnchanged: updateIfUnchangedMock };
});
vi.mock(
  "@/views/DataPagesApp/AvaPage/utils/DataPageColumnBindingPreparation/DataPageColumnBindingPreparation",
  () => {
    return {
      DataPageColumnBindingPreparation: {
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

const DATA_PAGE = {
  id: "d-1",
  workspaceId: "ws-1",
  name: "COVID 2022",
  updatedAt: "2026-11-10T10:00:00Z",
  config: { root: { props: { title: "COVID 2022" } }, content: [] },
};
afterEach(() => {
  vi.resetAllMocks();
});

describe("loadWorkspaceDataPageCandidates", () => {
  it("lists the workspace's dashboards with chart counts", async () => {
    getAllMock.mockResolvedValue([DATA_PAGE]);

    await expect(
      AgentDataPages.loadWorkspaceDataPageCandidates("ws-1"),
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

describe("canEditDataPage", () => {
  it("resolves true when the user can edit the dashboard", async () => {
    canAccessMock.mockResolvedValue(true);

    await expect(AgentDataPages.canEditDataPage("d-1")).resolves.toBe(true);
    expect(canAccessMock).toHaveBeenCalledWith({
      resourceType: "data_page",
      resourceId: "d-1",
      minRole: "editor",
    });
  });
});

it("leaves new-format pages out of legacy agent candidates", async () => {
  getAllMock.mockResolvedValue([
    DATA_PAGE,
    { ...DATA_PAGE, id: "new", config: {} },
  ]);
  const candidates =
    await AgentDataPages.loadWorkspaceDataPageCandidates("ws-1");
  expect(candidates.map(prop("id"))).toEqual(["d-1"]);
});
