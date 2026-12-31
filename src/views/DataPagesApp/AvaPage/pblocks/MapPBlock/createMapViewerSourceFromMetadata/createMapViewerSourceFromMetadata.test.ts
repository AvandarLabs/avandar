import { describe, expect, it } from "vitest";
import { createMapViewerSourceFromMetadata } from "@/views/DataPagesApp/AvaPage/pblocks/MapPBlock/createMapViewerSourceFromMetadata/createMapViewerSourceFromMetadata";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";

const MAP_ID = "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id;
const DATA_PAGE_ID = "00000000-0000-4000-8000-0000000000d1" as DataPage.Id;
const WORKSPACE_ID = "00000000-0000-4000-8000-0000000000aa" as Workspace.Id;

describe("createMapViewerSourceFromMetadata", () => {
  it("reads a public page's map from its snapshot", () => {
    expect(
      createMapViewerSourceFromMetadata({
        mapId: MAP_ID,
        metadata: {
          auth: "public",
          dataPageId: DATA_PAGE_ID,
          snapshotRevision: "rev-1",
        },
      }),
    ).toEqual({
      type: "snapshot",
      mapId: MAP_ID,
      dataPageId: DATA_PAGE_ID,
      snapshotRevision: "rev-1",
    });
  });

  it.each(["workspace", "workspace_published"] as const)(
    "draws a %s page's map live",
    (auth) => {
      expect(
        createMapViewerSourceFromMetadata({
          mapId: MAP_ID,
          metadata:
            auth === "workspace"
              ? { auth, dataPageId: DATA_PAGE_ID, workspaceId: WORKSPACE_ID }
              : {
                  auth,
                  dataPageId: DATA_PAGE_ID,
                  workspaceId: WORKSPACE_ID,
                  snapshotRevision: "rev-1",
                },
        }),
      ).toEqual({ type: "live", mapId: MAP_ID, workspaceId: WORKSPACE_ID });
    },
  );
});
