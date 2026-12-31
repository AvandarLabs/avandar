/** Covers the files listed in the workspace deletion preview. */
import { describe, expect, it } from "vitest";
import { WorkspaceDeletion } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";
import {
  createFakeClient,
  createStore,
  DRAFT_ONLY_PAGE_ID,
  WORKSPACE_ID,
} from "$/workspaces/WorkspaceDeletion/__tests__/WorkspaceDeletion.fixtures.ts";

describe("WorkspaceDeletion.listFiles", () => {
  it("lists a draft-only page's pictures for the deletion preview", async () => {
    const path = `${DRAFT_ONLY_PAGE_ID}/cover.png`;
    const store = createStore({
      dataPageIds: [DRAFT_ONLY_PAGE_ID],
      filesByBucket: { "data-page-pictures": [path] },
    });

    await expect(
      WorkspaceDeletion.listFiles({
        supabaseAdminClient: createFakeClient(store),
        workspaceId: WORKSPACE_ID,
      }),
    ).resolves.toEqual([{ bucket: "data-page-pictures", paths: [path] }]);
  });

  it("lists every file in a nested folder that spans several pages", async () => {
    const paths = Array.from({ length: 250 }, (_, index) => {
      return `${WORKSPACE_ID}/datasets/nested/file-${index}.parquet`;
    });
    const store = createStore({ filesByBucket: { workspaces: paths } });

    const fileLists = await WorkspaceDeletion.listFiles({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
    });

    expect(
      fileLists
        .flatMap((fileList) => {
          return fileList.paths;
        })
        .toSorted(),
    ).toEqual(paths.toSorted());
  });
});
