/** Covers workspace deletion and its best-effort storage cleanup. */
import { describe, expect, it } from "vitest";
import { OLD_SNAPSHOT_FOLDER } from "$/models/DataPage/translateStoredNames/translateStoredNames.ts";
import {
  createFakeClient,
  createRevoker,
  createStore,
  DRAFT_ONLY_PAGE_ID,
  POSTGREST_MAX_ROWS,
  WORKSPACE_ID,
} from "$/workspaces/WorkspaceDeletion/__tests__/WorkspaceDeletion.fixtures.ts";
import { WorkspaceDeletion } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";
import type { WorkspaceCleanupFailure } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";

const DATA_PAGE_ID = "22222222-2222-4222-8222-222222222222";
const ANOTHER_DATA_PAGE_ID = "44444444-4444-4444-8444-444444444444";
const PICTURE_BUCKET = "data-page-pictures";
const PICTURE_FAILURES = [
  {
    operation: "listing",
    failure: { failingListBucket: PICTURE_BUCKET },
    message: /Listing data-page-pictures\/.*storage is down/u,
  },
  {
    operation: "removing",
    failure: { failingRemoveBucket: PICTURE_BUCKET },
    message: /Removing files from data-page-pictures.*storage is down/u,
  },
] as const;

describe("WorkspaceDeletion.deleteWorkspace", () => {
  it("revokes and deletes the subscription, removes files and snapshots, then deletes the workspace row", async () => {
    const store = createStore({
      subscription: { id: "subscription-1", polar_subscription_id: "polar-1" },
      dataPageIds: [DATA_PAGE_ID],
      filesByBucket: {
        workspaces: [`${WORKSPACE_ID}/datasets/a.parquet`],
        published: [`data-pages/${DATA_PAGE_ID}/snapshot.json`],
      },
    });

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
    });

    expect(store.calls).toEqual([
      "revoke:polar-1",
      "delete:subscriptions",
      "remove:workspaces:1",
      "remove:published:1",
      "delete:workspaces",
      `list:${PICTURE_BUCKET}:${DATA_PAGE_ID}`,
    ]);
  });

  it("removes the closed copies in the folder pages were published to before", async () => {
    const store = createStore({
      dataPageIds: [DATA_PAGE_ID],
      filesByBucket: {
        published: [
          `data-pages/${DATA_PAGE_ID}/snapshot.json`,
          `${OLD_SNAPSHOT_FOLDER}/${DATA_PAGE_ID}/snapshot.json`,
        ],
        "published-private": [
          `${OLD_SNAPSHOT_FOLDER}/${DATA_PAGE_ID}/snapshot.json`,
        ],
      },
    });

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
    });

    expect(store.filesByBucket).toEqual({
      published: [],
      "published-private": [],
    });
  });

  it("counts pictures removed for both published and draft-only pages", async () => {
    const otherPagePicture = "another-page/cover.png";
    const store = createStore({
      dataPageIds: [DATA_PAGE_ID, DRAFT_ONLY_PAGE_ID],
      filesByBucket: {
        published: [`data-pages/${DATA_PAGE_ID}/snapshot.json`],
        "data-page-pictures": [
          `${DATA_PAGE_ID}/cover.png`,
          `${DRAFT_ONLY_PAGE_ID}/logo.webp`,
          otherPagePicture,
        ],
      },
    });

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
    });

    expect(result.removedFileCount).toBe(3);
    expect(store.filesByBucket).toEqual({
      published: [],
      "data-page-pictures": [otherPagePicture],
    });
  });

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

  it("excludes a draft picture removed by another cleanup after listing", async () => {
    const unusedPicture = `${DRAFT_ONLY_PAGE_ID}/unused.png`;
    const store = createStore({
      dataPageIds: [DRAFT_ONLY_PAGE_ID],
      filesByBucket: {
        [PICTURE_BUCKET]: [unusedPicture, `${DRAFT_ONLY_PAGE_ID}/cover.png`],
      },
      pathRemovedAfterListing: unusedPicture,
    });

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
    });

    expect(result.removedFileCount).toBe(1);
    expect(store.filesByBucket[PICTURE_BUCKET]).toEqual([]);
  });

  it("removes more than 1,000 files in calls of at most 1,000 paths", async () => {
    const paths = Array.from({ length: 2345 }, (_, index) => {
      return `${WORKSPACE_ID}/datasets/file-${index}.parquet`;
    });
    const store = createStore({ filesByBucket: { workspaces: paths } });

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
    });

    expect(
      store.calls.filter((call) => {
        return call.startsWith("remove:");
      }),
    ).toEqual([
      "remove:workspaces:1000",
      "remove:workspaces:1000",
      "remove:workspaces:345",
    ]);
    expect(result.removedFileCount).toBe(2345);
  });

  it("removes the snapshot of a dashboard past PostgREST's 1,000-row cap", async () => {
    const dataPageIds = Array.from(
      { length: POSTGREST_MAX_ROWS + 1 },
      (_, index) => {
        return `data-page-${String(index).padStart(4, "0")}`;
      },
    );
    // The last id in both stored and sorted order, so a single unpaged read
    // never returns it.
    const beyondCapDataPageId = `data-page-${POSTGREST_MAX_ROWS}`;
    const store = createStore({
      dataPageIds,
      filesByBucket: {
        published: [`data-pages/${beyondCapDataPageId}/snapshot.json`],
      },
    });

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
    });

    expect(store.filesByBucket.published).toEqual([]);
    expect(result.removedFileCount).toBe(1);
  });

  it("throws before deleting the workspace row when a file removal fails and no failure handler is given", async () => {
    const store = createStore({
      filesByBucket: { workspaces: [`${WORKSPACE_ID}/datasets/a.parquet`] },
      failingRemoveBucket: "workspaces",
    });

    await expect(
      WorkspaceDeletion.deleteWorkspace({
        supabaseAdminClient: createFakeClient(store),
        workspaceId: WORKSPACE_ID,
        revokePolarSubscription: createRevoker(store),
      }),
    ).rejects.toThrow("storage is down");
    expect(store.calls).not.toContain("delete:workspaces");
  });

  it("reports a file removal failure to the handler and still deletes the workspace row", async () => {
    const store = createStore({
      filesByBucket: { workspaces: [`${WORKSPACE_ID}/datasets/a.parquet`] },
      failingRemoveBucket: "workspaces",
    });
    const failures: WorkspaceCleanupFailure[] = [];

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
      onCleanupFailure: (failure) => {
        failures.push(failure);
      },
    });

    expect(
      failures.map((failure) => {
        return failure.step;
      }),
    ).toEqual(["workspaceFiles"]);
    expect(store.calls).toContain("delete:workspaces");
  });

  it.each(PICTURE_FAILURES)(
    "removes and counts both published buckets when $operation draft pictures fails with a failure handler",
    async ({ failure, message }) => {
      const picture = `${DATA_PAGE_ID}/cover.png`;
      const store = createStore({
        ...failure,
        dataPageIds: [DATA_PAGE_ID, ANOTHER_DATA_PAGE_ID],
        filesByBucket: {
          published: [
            `data-pages/${DATA_PAGE_ID}/snapshot.json`,
            `data-pages/${ANOTHER_DATA_PAGE_ID}/snapshot.json`,
          ],
          "published-private": [
            `${OLD_SNAPSHOT_FOLDER}/${DATA_PAGE_ID}/snapshot.json`,
            `data-pages/${ANOTHER_DATA_PAGE_ID}/snapshot.json`,
          ],
          [PICTURE_BUCKET]: [picture],
        },
      });
      const failures: WorkspaceCleanupFailure[] = [];

      const result = await WorkspaceDeletion.deleteWorkspace({
        supabaseAdminClient: createFakeClient(store),
        workspaceId: WORKSPACE_ID,
        revokePolarSubscription: createRevoker(store),
        onCleanupFailure: (cleanupFailure) => {
          failures.push(cleanupFailure);
        },
      });

      expect(store.filesByBucket).toEqual({
        published: [],
        "published-private": [],
        [PICTURE_BUCKET]: [picture],
      });
      expect(result.removedFileCount).toBe(4);
      expect(failures).toMatchObject([
        {
          step: "dataPagePictures",
          workspaceId: WORKSPACE_ID,
          error: { message: expect.stringMatching(message) },
        },
      ]);
      const firstPictureCall = store.calls.findIndex((call) => {
        return call.startsWith(`list:${PICTURE_BUCKET}:`);
      });
      expect(firstPictureCall).toBeGreaterThan(
        store.calls.indexOf("delete:workspaces"),
      );
    },
  );

  it("counts the completed picture batch and published files when a later picture batch fails", async () => {
    const removedPictures = Array.from({ length: 1000 }, (_, index) => {
      return `${DATA_PAGE_ID}/picture-${String(index).padStart(4, "0")}.png`;
    });
    const remainingPicture = `${DATA_PAGE_ID}/picture-1000.png`;
    const store = createStore({
      failingRemovePath: remainingPicture,
      dataPageIds: [DATA_PAGE_ID],
      filesByBucket: {
        published: [`data-pages/${DATA_PAGE_ID}/snapshot.json`],
        "published-private": [`data-pages/${DATA_PAGE_ID}/snapshot.json`],
        [PICTURE_BUCKET]: [...removedPictures, remainingPicture],
      },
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

    expect(result.removedFileCount).toBe(1002);
    expect(store.filesByBucket).toEqual({
      published: [],
      "published-private": [],
      [PICTURE_BUCKET]: [remainingPicture],
    });
    expect(failures).toMatchObject([{ step: "dataPagePictures" }]);
    expect(
      store.calls.filter((call) => {
        return !call.startsWith("list:");
      }),
    ).toEqual([
      "remove:published:1",
      "remove:published-private:1",
      "delete:workspaces",
      "remove:data-page-pictures:1000",
      "remove:data-page-pictures:1",
    ]);
  });

  it.each(PICTURE_FAILURES)(
    "reports the failed picture prefix after the cascade when $operation fails without a handler",
    async ({ failure, message }) => {
      const store = createStore({
        ...failure,
        dataPageIds: [DATA_PAGE_ID],
        filesByBucket: { [PICTURE_BUCKET]: [`${DATA_PAGE_ID}/cover.png`] },
      });

      await expect(
        WorkspaceDeletion.deleteWorkspace({
          supabaseAdminClient: createFakeClient(store),
          workspaceId: WORKSPACE_ID,
          revokePolarSubscription: createRevoker(store),
        }),
      ).rejects.toThrow(new RegExp(`${DATA_PAGE_ID}.*${message.source}`, "u"));
      expect(store.dataPageIds).toEqual([]);
      expect(store.calls[0]).toBe("delete:workspaces");
    },
  );

  it("deletes a native free subscription without calling Polar", async () => {
    const store = createStore({
      subscription: { id: "subscription-1", polar_subscription_id: null },
    });

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: createRevoker(store),
    });

    expect(store.calls).toEqual(["delete:subscriptions", "delete:workspaces"]);
  });
});
