import { describe, expect, it, vi } from "vitest";
import { DataPageSnapshotTransition } from "./DataPageSnapshotTransition";
import type { DataPage } from "$/models/DataPage/DataPage";

const DATA_PAGE_ID = "11111111-1111-4111-8111-111111111111" as DataPage.Id;

describe("DataPageSnapshotTransition.makeSnapshotTransitionPlanFromVisibility", () => {
  it("uploads workspace snapshots before clearing public snapshots", () => {
    expect(
      DataPageSnapshotTransition.makeSnapshotTransitionPlanFromVisibility(
        "workspace",
      ),
    ).toEqual({
      uploadBucket: "published-private",
      clearBucket: "published",
    });
  });

  it("uploads public snapshots before clearing workspace snapshots", () => {
    expect(
      DataPageSnapshotTransition.makeSnapshotTransitionPlanFromVisibility(
        "public",
      ),
    ).toEqual({
      uploadBucket: "published",
      clearBucket: "published-private",
    });
  });
});

describe("DataPageSnapshotTransition.clearAllSnapshotBuckets", () => {
  it("clears public and workspace snapshot buckets", async () => {
    const deleteDatasetsForDataPage = vi.fn().mockResolvedValue(undefined);

    await DataPageSnapshotTransition.clearAllSnapshotBuckets({
      assertCanDelete: vi.fn().mockResolvedValue(undefined),
      dataPageId: DATA_PAGE_ID,
      deleteDatasetsForDataPage,
    });

    expect(deleteDatasetsForDataPage).toHaveBeenCalledTimes(2);
    expect(
      deleteDatasetsForDataPage.mock.calls.map(([options]) => {
        return options.bucket;
      }),
    ).toEqual(["published", "published-private"]);
  });

  it("attempts both buckets and reports a cleanup failure", async () => {
    const cleanupError = new Error("cleanup failed");
    const deleteDatasetsForDataPage = vi
      .fn()
      .mockRejectedValueOnce(cleanupError);

    await expect(
      DataPageSnapshotTransition.clearAllSnapshotBuckets({
        assertCanDelete: vi.fn().mockResolvedValue(undefined),
        dataPageId: DATA_PAGE_ID,
        deleteDatasetsForDataPage,
      }),
    ).rejects.toBe(cleanupError);

    expect(deleteDatasetsForDataPage).toHaveBeenCalledTimes(2);
  });

  it("serializes bucket cleanup heartbeats that advance the same CAS row", async () => {
    let markPublicStarted: (() => void) | undefined;
    let releasePublic: (() => void) | undefined;
    const publicStarted = new Promise<void>((resolve) => {
      markPublicStarted = resolve;
    });
    const publicPaused = new Promise<void>((resolve) => {
      releasePublic = resolve;
    });
    const assertCanDelete = vi.fn().mockResolvedValue(undefined);
    const deleteDatasetsForDataPage = vi.fn(
      async ({ assertCanDelete: assertCurrentClaim, bucket }) => {
        await assertCurrentClaim();
        if (bucket === "published") {
          markPublicStarted?.();
          await publicPaused;
        }
      },
    );

    const cleanupPromise = DataPageSnapshotTransition.clearAllSnapshotBuckets({
      assertCanDelete,
      dataPageId: DATA_PAGE_ID,
      deleteDatasetsForDataPage,
    });
    await publicStarted;

    expect(deleteDatasetsForDataPage).toHaveBeenCalledTimes(1);
    expect(assertCanDelete).toHaveBeenCalledTimes(1);

    releasePublic?.();
    await cleanupPromise;
    expect(deleteDatasetsForDataPage).toHaveBeenCalledTimes(2);
    expect(assertCanDelete).toHaveBeenCalledTimes(2);
  });
});
