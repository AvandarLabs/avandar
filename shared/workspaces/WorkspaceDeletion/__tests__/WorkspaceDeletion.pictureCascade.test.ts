/** Covers draft picture cleanup at the workspace cascade boundary. */
import { describe, expect, it } from "vitest";
import {
  ANOTHER_DATA_PAGE_ID,
  createFakeClient,
  createRevoker,
  createStore,
  DATA_PAGE_ID,
  PICTURE_BUCKET,
  WORKSPACE_ID,
} from "$/workspaces/WorkspaceDeletion/__tests__/WorkspaceDeletion.fixtures.ts";
import { WorkspaceDeletion } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";
import type { WorkspaceCleanupFailure } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";

describe("WorkspaceDeletion.deleteWorkspace picture cascade", () => {
  it("sweeps pictures from the page IDs returned by the committed cascade", async () => {
    const store = createStore({
      dataPageIds: [DATA_PAGE_ID],
      picturesAddedAtCascade: [
        `${DATA_PAGE_ID}/latest.png`,
        `${ANOTHER_DATA_PAGE_ID}/new-page.png`,
      ],
      filesByBucket: {
        published: [`data-pages/${DATA_PAGE_ID}/snapshot.json`],
        [PICTURE_BUCKET]: [
          `${DATA_PAGE_ID}/existing.png`,
          "other-page/other.png",
        ],
      },
    });

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
    });

    expect(result.removedFileCount).toBe(4);
    expect(store.calls).toEqual([
      "remove:published:1",
      "delete:workspaces",
      `list:${PICTURE_BUCKET}:${DATA_PAGE_ID}`,
      `list:${PICTURE_BUCKET}:${ANOTHER_DATA_PAGE_ID}`,
      `remove:${PICTURE_BUCKET}:2`,
      `remove:${PICTURE_BUCKET}:1`,
    ]);
    expect(store.filesByBucket[PICTURE_BUCKET]).toEqual([
      "other-page/other.png",
    ]);
  });

  it("does not touch draft pictures when the cascade fails", async () => {
    const picture = `${DATA_PAGE_ID}/cover.png`;
    const store = createStore({
      dataPageIds: [DATA_PAGE_ID],
      filesByBucket: { [PICTURE_BUCKET]: [picture] },
      workspaceDeleteFailure: new Error("workspace deletion failed"),
    });

    await expect(
      WorkspaceDeletion.deleteWorkspace({
        supabaseAdminClient: createFakeClient(store),
        workspaceId: WORKSPACE_ID,
        revokePolarSubscription: createRevoker(store),
      }),
    ).rejects.toThrow("workspace deletion failed");
    expect(store.filesByBucket[PICTURE_BUCKET]).toEqual([picture]);
    expect(store.calls).toEqual([]);
  });

  it("sweeps the other page pictures after one folder listing fails", async () => {
    const failedPicture = `${DATA_PAGE_ID}/cover.png`;
    const store = createStore({
      dataPageIds: [DATA_PAGE_ID, ANOTHER_DATA_PAGE_ID],
      filesByBucket: {
        [PICTURE_BUCKET]: [failedPicture, `${ANOTHER_DATA_PAGE_ID}/logo.webp`],
      },
      failingListPrefix: DATA_PAGE_ID,
    });

    const failures: WorkspaceCleanupFailure[] = [];
    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
      onCleanupFailure: (failure) => {
        failures.push(failure);
      },
    });

    expect(result.removedFileCount).toBe(1);
    expect(store.filesByBucket[PICTURE_BUCKET]).toEqual([failedPicture]);
    expect(failures).toMatchObject([
      {
        step: "dataPagePictures",
        error: { message: expect.stringContaining(DATA_PAGE_ID) },
      },
    ]);
    expect(failures[0]?.error).not.toMatchObject({
      message: expect.stringContaining(ANOTHER_DATA_PAGE_ID),
    });
  });
});
