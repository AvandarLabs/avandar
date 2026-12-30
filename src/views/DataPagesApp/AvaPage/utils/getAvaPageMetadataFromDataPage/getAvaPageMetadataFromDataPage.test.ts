import { describe, expect, it } from "vitest";
import { getAvaPageMetadataFromDataPage } from "@/views/DataPagesApp/AvaPage/utils/getAvaPageMetadataFromDataPage/getAvaPageMetadataFromDataPage";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";

const DATA_PAGE_ID = "11111111-1111-4111-8111-111111111111" as DataPage.Id;
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222" as Workspace.Id;
const SNAPSHOT_REVISION = "33333333-3333-4333-8333-333333333333";

function _makeDataPage(
  visibility: DataPage.Visibility,
): Parameters<typeof getAvaPageMetadataFromDataPage>[0]["data_page"] {
  // The metadata resolver reads only the data page identity, workspace, and
  // visibility. Keeping this fixture focused makes those routing inputs clear.
  return {
    id: DATA_PAGE_ID,
    snapshotRevision: SNAPSHOT_REVISION,
    updatedAt: "2026-08-14T01:00:00.000Z",
    workspaceId: WORKSPACE_ID,
    visibility,
  };
}

describe("getAvaPageMetadataFromDataPage", () => {
  it("always reads live workspace data in the editor", () => {
    (["draft", "workspace", "public"] as const).forEach((visibility) => {
      expect(
        getAvaPageMetadataFromDataPage({
          dataPage: _makeDataPage(visibility),
          surface: "editor",
        }),
      ).toEqual({
        auth: "workspace",
        workspaceId: "22222222-2222-4222-8222-222222222222",
        dataPageId: "11111111-1111-4111-8111-111111111111",
      });
    });
  });

  it("reads the private snapshot for a workspace-published dashboard", () => {
    expect(
      getAvaPageMetadataFromDataPage({
        dataPage: _makeDataPage("workspace"),
        surface: "published",
      }),
    ).toEqual({
      auth: "workspace_published",
      workspaceId: "22222222-2222-4222-8222-222222222222",
      dataPageId: "11111111-1111-4111-8111-111111111111",
      snapshotRevision: SNAPSHOT_REVISION,
    });
  });

  it("reads the public snapshot for a public dashboard", () => {
    expect(
      getAvaPageMetadataFromDataPage({
        dataPage: _makeDataPage("public"),
        surface: "published",
      }),
    ).toEqual({
      auth: "public",
      workspaceId: undefined,
      dataPageId: "11111111-1111-4111-8111-111111111111",
      snapshotRevision: SNAPSHOT_REVISION,
    });
  });

  it("falls back to live data when previewing a draft", () => {
    expect(
      getAvaPageMetadataFromDataPage({
        dataPage: _makeDataPage("draft"),
        surface: "preview",
      }),
    ).toEqual({
      auth: "workspace",
      workspaceId: "22222222-2222-4222-8222-222222222222",
      dataPageId: "11111111-1111-4111-8111-111111111111",
    });
  });

  it("shows what a viewer sees when previewing a published dashboard", () => {
    expect(
      getAvaPageMetadataFromDataPage({
        dataPage: _makeDataPage("workspace"),
        surface: "preview",
      }),
    ).toEqual({
      auth: "workspace_published",
      workspaceId: "22222222-2222-4222-8222-222222222222",
      dataPageId: "11111111-1111-4111-8111-111111111111",
      snapshotRevision: SNAPSHOT_REVISION,
    });
  });

  it("rejects published metadata without a committed snapshot pointer", () => {
    expect(() => {
      getAvaPageMetadataFromDataPage({
        dataPage: {
          ..._makeDataPage("public"),
          snapshotRevision: undefined,
        },
        surface: "published",
      });
    }).toThrow("snapshotRevision");
  });
});
