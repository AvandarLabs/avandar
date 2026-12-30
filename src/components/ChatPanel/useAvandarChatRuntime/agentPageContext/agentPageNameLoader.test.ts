import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAgentPageNameLoader } from "./agentPageNameLoader";
import type { Workspace } from "$/models/Workspace/Workspace";

const { dataPageClient, mapClient, conceptClient } = vi.hoisted(() => {
  return {
    dataPageClient: { getById: vi.fn(), getAll: vi.fn() },
    mapClient: { getById: vi.fn() },
    conceptClient: { getById: vi.fn() },
  };
});

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return { DataPageClient: dataPageClient };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return { AvaMapClient: mapClient };
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return { ConceptClient: conceptClient };
});

const WORKSPACE_ID = "ws-here" as Workspace.Id;
const OTHER_WORKSPACE_ID = "ws-elsewhere";
const DATA_PAGE_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

function _dataPageRow(workspaceId: string) {
  return {
    id: DATA_PAGE_ID,
    name: "Measles",
    config: { content: [] },
    workspaceId,
  };
}

describe("createAgentPageNameLoader", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("returns a dashboard from this workspace by id", async () => {
    dataPageClient.getById.mockResolvedValue(_dataPageRow(WORKSPACE_ID));

    const dataPage =
      await createAgentPageNameLoader(WORKSPACE_ID).getDataPage(DATA_PAGE_ID);

    expect(dataPage).toEqual({
      id: DATA_PAGE_ID,
      name: "Measles",
      config: { content: [] },
    });
  });

  it("treats a dashboard from another workspace as missing", async () => {
    dataPageClient.getById.mockResolvedValue(
      _dataPageRow(OTHER_WORKSPACE_ID),
    );

    const loader = createAgentPageNameLoader(WORKSPACE_ID);

    await expect(loader.getDataPage(DATA_PAGE_ID)).resolves.toBeUndefined();
  });

  it("finds a dashboard by slug inside this workspace", async () => {
    dataPageClient.getAll.mockResolvedValue([_dataPageRow(WORKSPACE_ID)]);

    const dataPage =
      await createAgentPageNameLoader(WORKSPACE_ID).getDataPage(
        "measles-2026",
      );

    expect(dataPageClient.getAll).toHaveBeenCalledWith({
      where: {
        slug: { eq: "measles-2026" },
        visibility: { eq: "workspace" },
        workspace_id: { eq: WORKSPACE_ID },
      },
    });
    expect(dataPageClient.getById).not.toHaveBeenCalled();
    expect(dataPage?.id).toBe(DATA_PAGE_ID);
  });

  it("treats a slug match from another workspace as missing", async () => {
    dataPageClient.getAll.mockResolvedValue([
      _dataPageRow(OTHER_WORKSPACE_ID),
    ]);

    const loader = createAgentPageNameLoader(WORKSPACE_ID);

    await expect(loader.getDataPage("measles-2026")).resolves.toBeUndefined();
  });

  it("names a map only from this workspace", async () => {
    const loader = createAgentPageNameLoader(WORKSPACE_ID);

    mapClient.getById.mockResolvedValue({
      name: "Here",
      workspaceId: WORKSPACE_ID,
    });
    await expect(loader.getMapName("map-id")).resolves.toBe("Here");

    mapClient.getById.mockResolvedValue({
      name: "There",
      workspaceId: OTHER_WORKSPACE_ID,
    });
    await expect(loader.getMapName("map-id")).resolves.toBeUndefined();
  });

  it("names a case type only from this workspace", async () => {
    const loader = createAgentPageNameLoader(WORKSPACE_ID);

    conceptClient.getById.mockResolvedValue({
      name: "Measles case",
      workspaceId: WORKSPACE_ID,
    });
    await expect(loader.getCaseTypeName("concept-id")).resolves.toBe(
      "Measles case",
    );

    conceptClient.getById.mockResolvedValue({
      name: "Other",
      workspaceId: OTHER_WORKSPACE_ID,
    });
    await expect(loader.getCaseTypeName("concept-id")).resolves.toBeUndefined();
  });
});
