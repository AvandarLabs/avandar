/** Covers picture listing and removal from draft folders. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLEANUP,
  DELETE_CLAIM,
  OLD,
  OTHER_SESSION,
  PAGE_ID,
  PNG_ID,
  RECENT,
  DataPagePictureClient,
  PictureStorageMocks,
  resetPictureStorageMocks,
} from "./DataPagePictureClient.fixtures";

const {
  bucket,
  storageFrom,
  tableFrom,
  select,
  eq,
  revisionHeader,
  revisionCheck,
  getCurrentSession,
} = PictureStorageMocks;

beforeEach(resetPictureStorageMocks);

describe("DataPagePictureClient.deleteUnused", () => {
  it("deletes an old unused file after confirming the stored revision", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: PNG_ID, created_at: OLD }],
      error: null,
    });
    const revision = Promise.withResolvers<{ count: number }>();
    revisionCheck.mockReturnValueOnce(revision.promise);

    const cleanup = DataPagePictureClient.deleteUnused(CLEANUP);
    await vi.waitFor(() => {
      expect(revisionCheck).toHaveBeenCalledOnce();
    });
    expect(tableFrom).toHaveBeenCalledExactlyOnceWith("data_pages__drafts");
    expect(select).toHaveBeenCalledExactlyOnceWith("data_page_id", {
      count: "exact",
      head: true,
    });
    expect(eq.mock.calls).toEqual([
      ["data_page_id", PAGE_ID],
      ["revision", 7],
    ]);
    expect(revisionHeader).toHaveBeenCalledExactlyOnceWith(
      "Authorization",
      "Bearer owner-token",
    );
    expect(bucket.setHeader).toHaveBeenCalledExactlyOnceWith(
      "Authorization",
      "Bearer owner-token",
    );
    expect(bucket.setHeader).toHaveBeenCalledBefore(bucket.list);
    expect(bucket.remove).not.toHaveBeenCalled();

    revision.resolve({ count: 1 });
    await cleanup;
    expect(bucket.remove).toHaveBeenCalledExactlyOnceWith([
      `${PAGE_ID}/${PNG_ID}`,
    ]);
  });

  it("skips a cleanup that starts under a different account", async () => {
    getCurrentSession.mockResolvedValue(OTHER_SESSION);

    await DataPagePictureClient.deleteUnused(CLEANUP);

    expect(storageFrom).not.toHaveBeenCalled();
  });

  it("stops cleanup when the account switches during listing", async () => {
    const listingStarted = Promise.withResolvers<void>();
    const listing = Promise.withResolvers<{
      data: Array<{ name: string; created_at: string }>;
      error: null;
    }>();
    bucket.list.mockImplementationOnce(() => {
      listingStarted.resolve();
      return listing.promise;
    });

    const cleanup = DataPagePictureClient.deleteUnused(CLEANUP);
    await listingStarted.promise;
    getCurrentSession.mockResolvedValue(OTHER_SESSION);
    listing.resolve({ data: [{ name: PNG_ID, created_at: OLD }], error: null });
    await cleanup;

    expect(revisionCheck).not.toHaveBeenCalled();
    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("stops cleanup when the account switches during revision confirmation", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: PNG_ID, created_at: OLD }],
      error: null,
    });
    const revisionStarted = Promise.withResolvers<void>();
    const revision = Promise.withResolvers<{ count: number }>();
    revisionCheck.mockImplementationOnce(() => {
      revisionStarted.resolve();
      return revision.promise;
    });

    const cleanup = DataPagePictureClient.deleteUnused(CLEANUP);
    await revisionStarted.promise;
    getCurrentSession.mockResolvedValue(OTHER_SESSION);
    revision.resolve({ count: 1 });
    await cleanup;

    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("skips listing when the draft changed less than a day ago", async () => {
    await DataPagePictureClient.deleteUnused({
      ...CLEANUP,
      draftUpdatedAt: RECENT,
    });

    expect(storageFrom).not.toHaveBeenCalled();
    expect(tableFrom).not.toHaveBeenCalled();
  });

  it("keeps an old unused file when the stored revision changed", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: PNG_ID, created_at: OLD }],
      error: null,
    });
    revisionCheck.mockResolvedValueOnce({ data: null, count: 0, error: null });

    await DataPagePictureClient.deleteUnused(CLEANUP);

    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("keeps an old unused file when the stored revision cannot be checked", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: PNG_ID, created_at: OLD }],
      error: null,
    });
    revisionCheck.mockRejectedValueOnce(new Error("Offline"));

    await expect(DataPagePictureClient.deleteUnused(CLEANUP)).rejects.toThrow(
      "Offline",
    );

    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("keeps an unused file created less than a day ago", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: PNG_ID, created_at: RECENT }],
      error: null,
    });

    await DataPagePictureClient.deleteUnused(CLEANUP);

    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("keeps an old file named inside an unknown block", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: PNG_ID, created_at: OLD }],
      error: null,
    });

    await DataPagePictureClient.deleteUnused({
      ...CLEANUP,
      storedText: JSON.stringify({
        blocks: [{ type: "future", asset: PNG_ID }],
      }),
    });

    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("keeps a file whose name is outside the picture format", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: "another-file.txt", created_at: OLD }],
      error: null,
    });

    await DataPagePictureClient.deleteUnused(CLEANUP);

    expect(bucket.remove).not.toHaveBeenCalled();
  });
});

describe("DataPagePictureClient.deleteAll", () => {
  it("scopes picture removal to the active page delete claim", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: PNG_ID, created_at: OLD }],
      error: null,
    });

    await DataPagePictureClient.deleteAll(DELETE_CLAIM);

    expect(bucket.setHeader).toHaveBeenCalledExactlyOnceWith(
      "x-client-info",
      `avandar-data-page-picture-delete/${PAGE_ID}/${DELETE_CLAIM.claimRevision}`,
    );
    expect(bucket.setHeader).toHaveBeenCalledBefore(bucket.remove);
    expect(bucket.remove).toHaveBeenCalledExactlyOnceWith([
      `${PAGE_ID}/${PNG_ID}`,
    ]);
  });

  it("lists sorted 100-object pages before removing everything in batches of at most 1000", async () => {
    const files = Array.from({ length: 1001 }, (_, index) => {
      const number = String(index).padStart(12, "0");
      return { name: `34000000-0000-4000-8000-${number}.png` };
    });
    bucket.list.mockImplementation(
      async (_folder: string, options: { offset: number; limit: number }) => {
        const { offset, limit } = options;
        return { data: files.slice(offset, offset + limit), error: null };
      },
    );

    await DataPagePictureClient.deleteAll(DELETE_CLAIM);

    expect(getCurrentSession).not.toHaveBeenCalled();
    expect(bucket.list.mock.calls).toEqual(
      [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].map((offset) => {
        return [
          PAGE_ID,
          { offset, limit: 100, sortBy: { column: "name", order: "asc" } },
        ];
      }),
    );
    expect(
      bucket.remove.mock.calls.map(([paths]) => {
        return paths.length;
      }),
    ).toEqual([1000, 1]);
    expect(
      bucket.remove.mock.calls.flatMap(([paths]) => {
        return paths;
      }),
    ).toEqual(
      files.map(({ name }) => {
        return `${PAGE_ID}/${name}`;
      }),
    );
  });

  it("leaves an empty picture folder alone", async () => {
    await DataPagePictureClient.deleteAll(DELETE_CLAIM);

    expect(bucket.list).toHaveBeenCalledOnce();
    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("rejects when storage leaves an object behind without an error", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: PNG_ID, created_at: OLD }],
      error: null,
    });
    bucket.remove.mockResolvedValueOnce({ data: [], error: null });

    await expect(DataPagePictureClient.deleteAll(DELETE_CLAIM)).rejects.toThrow(
      "could not be removed",
    );
  });
});
