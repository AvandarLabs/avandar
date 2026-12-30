import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentDataPages } from "@/clients/dataPages/AgentDataPages/AgentDataPages";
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
const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const MAP_BLOCK = { kind: "Map", mapId: M1 } as const;
const HEADING = { kind: "HeadingBlock", text: "Deaths" } as const;
const APPEND_OPTIONS = {
  workspaceId: "ws-1" as Workspace.Id,
  dataPageId: "d-1",
  block: HEADING,
} as const;

function _givenEditableDataPage(): void {
  canAccessMock.mockResolvedValue(true);
  getByIdMock.mockResolvedValue(DATA_PAGE);
  prepareDocumentMock.mockImplementation(async ({ data }) => {
    return data;
  });
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("appendBlockToDataPage", () => {
  it("saves the prepared block and invalidates the dashboard cache", async () => {
    _givenEditableDataPage();
    updateIfUnchangedMock.mockResolvedValue({ id: "d-1" });

    await expect(
      AgentDataPages.appendBlockToDataPage(APPEND_OPTIONS),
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
    _givenEditableDataPage();
    updateIfUnchangedMock
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ id: "d-1" });

    await expect(
      AgentDataPages.appendBlockToDataPage(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "saved",
    });
    expect(getByIdMock).toHaveBeenCalledTimes(2);
  });

  it("gives up as stale after the retry", async () => {
    _givenEditableDataPage();
    updateIfUnchangedMock.mockResolvedValue(undefined);

    await expect(
      AgentDataPages.appendBlockToDataPage(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "stale",
    });
  });

  it("is unavailable when the user lost edit access or the row is gone", async () => {
    canAccessMock.mockResolvedValue(false);

    await expect(
      AgentDataPages.appendBlockToDataPage(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "unavailable",
    });

    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue(undefined);

    await expect(
      AgentDataPages.appendBlockToDataPage(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "unavailable",
    });
  });

  it("reports a failed request as a network failure", async () => {
    canAccessMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(
      AgentDataPages.appendBlockToDataPage(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "failed",
    });
  });

  it("rejects a closed dashboard belonging to another workspace", async () => {
    canAccessMock.mockResolvedValue(true);
    getByIdMock.mockResolvedValue({ ...DATA_PAGE, workspaceId: "ws-other" });

    await expect(
      AgentDataPages.appendBlockToDataPage(APPEND_OPTIONS),
    ).resolves.toEqual({
      kind: "unavailable",
    });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("returns map_unavailable when a later map recheck finds revoked access", async () => {
    _givenEditableDataPage();
    readChatMapMock
      .mockResolvedValueOnce({
        kind: "ready",
        map: { id: M1, name: "Origins" },
      })
      .mockResolvedValueOnce({ kind: "unavailable" });
    updateIfUnchangedMock.mockResolvedValueOnce(undefined);

    const revoked = await AgentDataPages.appendBlockToDataPage({
      workspaceId: "ws-1" as Workspace.Id,
      dataPageId: "d-1",
      block: MAP_BLOCK,
    });

    expect(updateIfUnchangedMock).toHaveBeenCalledTimes(1);
    expect(readChatMapMock).toHaveBeenCalledTimes(2);
    expect(revoked).toEqual({ kind: "map_unavailable" });
  });

  it("returns failed when a map recheck hits a transport error", async () => {
    _givenEditableDataPage();
    readChatMapMock.mockResolvedValueOnce({ kind: "network_error" });
    const transport = await AgentDataPages.appendBlockToDataPage({
      workspaceId: "ws-1" as Workspace.Id,
      dataPageId: "d-1",
      block: MAP_BLOCK,
    });
    expect(transport).toEqual({ kind: "failed" });
  });

  it("returns stale without writing when isCurrent turns false before a Map write", async () => {
    _givenEditableDataPage();
    let current = true;
    readChatMapMock.mockImplementationOnce(async () => {
      current = false;
      return { kind: "ready", map: { id: M1, name: "Origins" } };
    });

    const result = await AgentDataPages.appendBlockToDataPage({
      workspaceId: "ws-1" as Workspace.Id,
      dataPageId: "d-1",
      block: MAP_BLOCK,
      isCurrent: () => {
        return current;
      },
    });

    expect(result).toEqual({ kind: "stale" });
    expect(updateIfUnchangedMock).not.toHaveBeenCalled();
  });

  it("returns true from canEditWorkspaceDataPage only when the dashboard belongs to the workspace", async () => {
    canAccessMock.mockResolvedValue(true);
    getAllMock.mockResolvedValueOnce([DATA_PAGE]);
    await expect(
      AgentDataPages.canEditWorkspaceDataPage({
        workspaceId: "ws-1",
        dataPageId: "d-1",
      }),
    ).resolves.toBe(true);

    getAllMock.mockResolvedValueOnce([]);
    await expect(
      AgentDataPages.canEditWorkspaceDataPage({
        workspaceId: "ws-1",
        dataPageId: "d-1",
      }),
    ).resolves.toBe(false);
  });
});
