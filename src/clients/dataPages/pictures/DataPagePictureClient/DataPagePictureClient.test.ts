/**
 * Covers the picture storage requests, retries and safeguards for draft
 * cleanup.
 */
import { StorageApiError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { createDraftPictureSource } from "@/clients/dataPages/pictures/DataPagePictureSource";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureFiles } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";

const {
  bucket,
  storageFrom,
  tableFrom,
  select,
  eq,
  revisionHeader,
  revisionCheck,
  prepare,
  isDesktop,
  getCurrentSession,
} = vi.hoisted(() => {
  const bucketMock = {
    upload: vi.fn(),
    download: vi.fn(),
    copy: vi.fn(),
    exists: vi.fn(),
    list: vi.fn(),
    remove: vi.fn<(paths: string[]) => Promise<unknown>>(),
    throwOnError: vi.fn(),
    setHeader: vi.fn(),
  };
  return {
    bucket: bucketMock,
    storageFrom: vi.fn(),
    tableFrom: vi.fn(),
    select: vi.fn(),
    eq: vi.fn(),
    revisionHeader: vi.fn(),
    revisionCheck: vi.fn(),
    prepare: vi.fn<typeof PictureFiles.prepare>(),
    isDesktop: vi.fn<() => boolean>(),
    getCurrentSession: vi.fn(),
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: tableFrom, storage: { from: storageFrom } };
      },
    },
  };
});
vi.mock("$/platform/isDesktop", () => {
  return { isDesktop };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession } };
});
vi.mock("@/clients/dataPages/pictures/PictureFiles/PictureFiles", () => {
  return { PictureFiles: { prepare } };
});

const PAGE_ID = "34000000-0000-4000-8000-000000000001" as DataPage.Id;
const OTHER_PAGE_ID = "34000000-0000-4000-8000-000000000002" as DataPage.Id;
const ACCOUNT_ID = "34000000-0000-4000-8000-000000000006" as User.Id;
const OWNER_SESSION = { user: { id: ACCOUNT_ID }, access_token: "owner-token" };
const OTHER_SESSION = {
  user: { id: "another-account" },
  access_token: "other-token",
};
const PNG_ID = "34000000-0000-4000-8000-000000000003.png";
const JPEG_ID = "34000000-0000-4000-8000-000000000004.jpg";
const WEBP_ID = "34000000-0000-4000-8000-000000000005.webp";
const CHOSEN = new Blob(["chosen"], { type: "image/jpeg" });
const REDRAWN = new Blob(["redrawn"], { type: "image/png" });
const PREPARED = {
  status: "ready",
  picture: { blob: REDRAWN, type: "image/png", width: 2000, height: 1000 },
} as const;

const OLD = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
const RECENT = new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString();
const CLEANUP = {
  dataPageId: PAGE_ID,
  expectedAccountId: ACCOUNT_ID,
  storedText: '{"blocks":[]}',
  revision: 7,
  draftUpdatedAt: OLD,
};

beforeEach(() => {
  vi.resetAllMocks();
  isDesktop.mockReturnValue(false);
  getCurrentSession.mockResolvedValue(OWNER_SESSION);
  prepare.mockResolvedValue(PREPARED);
  storageFrom.mockReturnValue(bucket);
  bucket.throwOnError.mockReturnValue(bucket);
  bucket.setHeader.mockReturnValue(bucket);
  bucket.upload.mockResolvedValue({ data: { path: PNG_ID }, error: null });
  bucket.list.mockResolvedValue({ data: [], error: null });
  bucket.remove.mockImplementation(async (paths) => {
    return {
      data: paths.map((name) => {
        return { name };
      }),
      error: null,
    };
  });

  const filters = {
    eq,
    setHeader: revisionHeader,
    throwOnError: revisionCheck,
  };
  tableFrom.mockReturnValue({ select });
  select.mockReturnValue(filters);
  eq.mockReturnValue(filters);
  revisionHeader.mockReturnValue(filters);
  revisionCheck.mockResolvedValue({ data: null, count: 1, error: null });
});

describe("DataPagePictureClient.upload", () => {
  it("does not send bytes when the account switches during preparation", async () => {
    const preparation =
      Promise.withResolvers<Awaited<ReturnType<typeof PictureFiles.prepare>>>();
    prepare.mockReturnValueOnce(preparation.promise);
    const upload = DataPagePictureClient.upload({
      dataPageId: PAGE_ID,
      file: CHOSEN,
      expectedAccountId: ACCOUNT_ID,
    });
    await vi.waitFor(() => {
      return expect(prepare).toHaveBeenCalled();
    });
    getCurrentSession.mockResolvedValue(OTHER_SESSION);
    preparation.resolve(PREPARED);
    await expect(upload).rejects.toThrow();
    expect(bucket.upload).not.toHaveBeenCalled();
  });

  it("stores the redrawn bytes under a new name with their actual format", async () => {
    const result = await DataPagePictureClient.upload({
      dataPageId: PAGE_ID,
      file: CHOSEN,
    });

    expect(prepare).toHaveBeenCalledExactlyOnceWith(CHOSEN);
    expect(result).toEqual({
      status: "stored",
      fileId: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/,
      ),
      width: 2000,
      height: 1000,
    });
    if (result.status !== "stored") {
      throw new Error("Expected the picture to be stored");
    }
    expect(storageFrom).toHaveBeenCalledExactlyOnceWith("data-page-pictures");
    expect(bucket.setHeader).toHaveBeenCalledWith(
      "Authorization",
      "Bearer owner-token",
    );
    expect(bucket.upload).toHaveBeenCalledExactlyOnceWith(
      `${PAGE_ID}/${result.fileId}`,
      REDRAWN,
      { contentType: "image/png", upsert: false },
    );
    expect(bucket.upload.mock.calls[0]?.[1]).toBe(REDRAWN);
  });

  it("counts an upload while preparing and storing the file", async () => {
    const preparation =
      Promise.withResolvers<Awaited<ReturnType<typeof PictureFiles.prepare>>>();
    const storageStarted = Promise.withResolvers<void>();
    const storageFinished = Promise.withResolvers<{
      data: { path: string };
      error: null;
    }>();
    prepare.mockReturnValueOnce(preparation.promise);
    bucket.upload.mockImplementationOnce(() => {
      storageStarted.resolve();
      return storageFinished.promise;
    });

    const upload = DataPagePictureClient.upload({
      dataPageId: PAGE_ID,
      file: CHOSEN,
    });
    expect(UploadsInProgress.hasAny()).toBe(true);
    expect(bucket.upload).not.toHaveBeenCalled();

    preparation.resolve(PREPARED);
    await storageStarted.promise;
    expect(UploadsInProgress.hasAny()).toBe(true);

    storageFinished.resolve({ data: { path: PNG_ID }, error: null });
    await expect(upload).resolves.toMatchObject({ status: "stored" });
    expect(UploadsInProgress.hasAny()).toBe(false);
  });

  it("forgets a refused upload without calling storage", async () => {
    prepare.mockResolvedValueOnce({ status: "refused", reason: "wrong_type" });

    const upload = DataPagePictureClient.upload({
      dataPageId: PAGE_ID,
      file: CHOSEN,
    });
    expect(UploadsInProgress.hasAny()).toBe(true);
    await expect(upload).resolves.toEqual({
      status: "refused",
      reason: "wrong_type",
    });

    expect(storageFrom).not.toHaveBeenCalled();
    expect(UploadsInProgress.hasAny()).toBe(false);
  });

  it("rejects and forgets an upload when storage fails", async () => {
    bucket.upload.mockRejectedValueOnce(new Error("Storage unavailable"));

    const upload = DataPagePictureClient.upload({
      dataPageId: PAGE_ID,
      file: CHOSEN,
    });
    expect(UploadsInProgress.hasAny()).toBe(true);
    await expect(upload).rejects.toThrow("Storage unavailable");
    expect(UploadsInProgress.hasAny()).toBe(false);
  });
});

describe("DataPagePictureClient.copyAll", () => {
  it("sends the first copy with the initiating token and skips the next file after an account change", async () => {
    const started = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<void>();
    bucket.copy.mockImplementationOnce(async () => {
      started.resolve();
      await finished.promise;
      return { data: { path: PNG_ID }, error: null };
    });

    const copy = DataPagePictureClient.copyAll({
      from: PAGE_ID,
      to: OTHER_PAGE_ID,
      fileIds: [PNG_ID, JPEG_ID],
    });
    await started.promise;
    getCurrentSession.mockResolvedValue(OTHER_SESSION);
    finished.resolve();

    await expect(copy).resolves.toEqual([JPEG_ID]);
    expect(bucket.setHeader).toHaveBeenCalledExactlyOnceWith(
      "Authorization",
      "Bearer owner-token",
    );
    expect(bucket.copy).toHaveBeenCalledExactlyOnceWith(
      `${PAGE_ID}/${PNG_ID}`,
      `${OTHER_PAGE_ID}/${PNG_ID}`,
    );
  });

  it("reports a failed and an unattempted picture when the account changes before any retry", async () => {
    const started = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<never>();
    bucket.copy.mockImplementationOnce(() => {
      started.resolve();
      return finished.promise;
    });

    const copy = DataPagePictureClient.copyAll({
      from: PAGE_ID,
      to: OTHER_PAGE_ID,
      fileIds: [PNG_ID, JPEG_ID],
      expectedAccountId: ACCOUNT_ID,
    });
    await started.promise;
    getCurrentSession.mockResolvedValue(OTHER_SESSION);
    finished.reject(new TypeError("Failed to fetch"));

    await expect(copy).resolves.toEqual([PNG_ID, JPEG_ID]);
    expect(bucket.copy).toHaveBeenCalledTimes(1);
    expect(bucket.exists).not.toHaveBeenCalled();
  });

  it("skips the destination lookup if the account changes during a conflicting retry", async () => {
    const started = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<never>();
    bucket.copy
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockImplementationOnce(() => {
        started.resolve();
        return finished.promise;
      });
    bucket.exists.mockResolvedValue({ data: true, error: null });

    const copy = DataPagePictureClient.copyAll({
      from: PAGE_ID,
      to: OTHER_PAGE_ID,
      fileIds: [PNG_ID],
      expectedAccountId: ACCOUNT_ID,
    });
    await started.promise;
    getCurrentSession.mockResolvedValue(OTHER_SESSION);
    finished.reject(new StorageApiError("Resource already exists", 409, "409"));

    await expect(copy).resolves.toEqual([PNG_ID]);
    expect(bucket.exists).not.toHaveBeenCalled();
  });

  it("reports all pictures missing if the expected account has already changed", async () => {
    getCurrentSession.mockResolvedValue(OTHER_SESSION);

    await expect(
      DataPagePictureClient.copyAll({
        from: PAGE_ID,
        to: OTHER_PAGE_ID,
        fileIds: [PNG_ID, JPEG_ID],
        expectedAccountId: ACCOUNT_ID,
      }),
    ).resolves.toEqual([PNG_ID, JPEG_ID]);
    expect(storageFrom).not.toHaveBeenCalled();
  });

  it("retries failures after the first pass and returns only the names that fail twice", async () => {
    bucket.copy
      .mockRejectedValueOnce(new Error("Temporary failure"))
      .mockRejectedValueOnce(new Error("File missing"))
      .mockResolvedValueOnce({ data: { path: WEBP_ID }, error: null })
      .mockResolvedValueOnce({ data: { path: PNG_ID }, error: null })
      .mockRejectedValueOnce(new Error("File still missing"));

    await expect(
      DataPagePictureClient.copyAll({
        from: PAGE_ID,
        to: OTHER_PAGE_ID,
        fileIds: [PNG_ID, JPEG_ID, WEBP_ID],
      }),
    ).resolves.toEqual([JPEG_ID]);
    expect(bucket.copy.mock.calls).toEqual([
      [`${PAGE_ID}/${PNG_ID}`, `${OTHER_PAGE_ID}/${PNG_ID}`],
      [`${PAGE_ID}/${JPEG_ID}`, `${OTHER_PAGE_ID}/${JPEG_ID}`],
      [`${PAGE_ID}/${WEBP_ID}`, `${OTHER_PAGE_ID}/${WEBP_ID}`],
      [`${PAGE_ID}/${PNG_ID}`, `${OTHER_PAGE_ID}/${PNG_ID}`],
      [`${PAGE_ID}/${JPEG_ID}`, `${OTHER_PAGE_ID}/${JPEG_ID}`],
    ]);
    expect(bucket.exists).not.toHaveBeenCalled();
  });

  it("counts a copy whose lost response is followed by a conflict and an existing destination", async () => {
    bucket.copy
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(
        new StorageApiError("Resource already exists", 409, "409"),
      );
    bucket.exists.mockResolvedValueOnce({ data: true, error: null });

    await expect(
      DataPagePictureClient.copyAll({
        from: PAGE_ID,
        to: OTHER_PAGE_ID,
        fileIds: [PNG_ID],
      }),
    ).resolves.toEqual([]);
    expect(bucket.exists).toHaveBeenCalledExactlyOnceWith(
      `${OTHER_PAGE_ID}/${PNG_ID}`,
    );
    expect(bucket.copy).toHaveBeenCalledTimes(2);
  });

  it("reports a picture missing when a conflicting retry has no destination object", async () => {
    bucket.copy
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(
        new StorageApiError("Resource already exists", 400, "409"),
      );
    bucket.exists.mockRejectedValueOnce(
      new StorageApiError("Object not found", 404, "404"),
    );

    await expect(
      DataPagePictureClient.copyAll({
        from: PAGE_ID,
        to: OTHER_PAGE_ID,
        fileIds: [PNG_ID],
      }),
    ).resolves.toEqual([PNG_ID]);
    expect(bucket.exists).toHaveBeenCalledExactlyOnceWith(
      `${OTHER_PAGE_ID}/${PNG_ID}`,
    );
  });

  it("counts the copy until the last retry settles", async () => {
    const retryStarted = Promise.withResolvers<void>();
    const retryFinished = Promise.withResolvers<never>();
    bucket.copy
      .mockRejectedValueOnce(new Error("File missing"))
      .mockImplementationOnce(() => {
        retryStarted.resolve();
        return retryFinished.promise;
      });

    const copy = DataPagePictureClient.copyAll({
      from: PAGE_ID,
      to: OTHER_PAGE_ID,
      fileIds: [PNG_ID],
    });
    expect(UploadsInProgress.hasAny()).toBe(true);

    await retryStarted.promise;
    expect(UploadsInProgress.hasAny()).toBe(true);

    retryFinished.reject(new Error("File still missing"));
    await expect(copy).resolves.toEqual([PNG_ID]);
    expect(UploadsInProgress.hasAny()).toBe(false);
  });
});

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

    await DataPagePictureClient.deleteAll({ dataPageId: PAGE_ID });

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
    await DataPagePictureClient.deleteAll({ dataPageId: PAGE_ID });

    expect(bucket.list).toHaveBeenCalledOnce();
    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it("rejects when storage leaves an object behind without an error", async () => {
    bucket.list.mockResolvedValueOnce({
      data: [{ name: PNG_ID, created_at: OLD }],
      error: null,
    });
    bucket.remove.mockResolvedValueOnce({ data: [], error: null });

    await expect(
      DataPagePictureClient.deleteAll({ dataPageId: PAGE_ID }),
    ).rejects.toThrow("could not be removed");
  });
});

describe("draft picture sources", () => {
  it("pins editor reads and cache identity to the opening account", async () => {
    bucket.download.mockResolvedValue({ data: REDRAWN, error: null });
    const source = createDraftPictureSource({
      dataPageId: PAGE_ID,
      expectedAccountId: ACCOUNT_ID,
    });
    expect(source.id).not.toBe(
      createDraftPictureSource({
        dataPageId: PAGE_ID,
        expectedAccountId: OTHER_SESSION.user.id as User.Id,
      }).id,
    );
    await expect(source.load(PNG_ID)).resolves.toBe(REDRAWN);
    expect(bucket.setHeader).toHaveBeenCalledWith(
      "Authorization",
      "Bearer owner-token",
    );
    getCurrentSession.mockResolvedValue(OTHER_SESSION);
    await expect(source.load(PNG_ID)).rejects.toThrow();
    expect(bucket.download).toHaveBeenCalledTimes(1);
  });

  it("loads the private picture as a blob and gives each draft its own cache identity", async () => {
    bucket.download.mockResolvedValueOnce({ data: REDRAWN, error: null });
    const source = createDraftPictureSource({ dataPageId: PAGE_ID });

    await expect(source.load(PNG_ID)).resolves.toBe(REDRAWN);
    expect(storageFrom).toHaveBeenCalledExactlyOnceWith("data-page-pictures");
    expect(bucket.download).toHaveBeenCalledExactlyOnceWith(
      `${PAGE_ID}/${PNG_ID}`,
    );
    expect(source.id).toBe(
      createDraftPictureSource({ dataPageId: PAGE_ID }).id,
    );
    expect(source.id).not.toBe(
      createDraftPictureSource({ dataPageId: OTHER_PAGE_ID }).id,
    );
  });

  it("rejects a download when storage cannot read the file", async () => {
    bucket.download.mockRejectedValueOnce(new Error("File missing"));

    await expect(
      DataPagePictureClient.download({
        dataPageId: PAGE_ID,
        fileId: PNG_ID,
      }),
    ).rejects.toThrow("File missing");
  });
});

describe("DataPagePictureClient on desktop", () => {
  it("rejects picture uploads and downloads without touching storage", async () => {
    isDesktop.mockReturnValue(true);

    await expect(
      DataPagePictureClient.upload({
        dataPageId: PAGE_ID,
        file: CHOSEN,
      }),
    ).rejects.toMatchObject({ name: "PicturesNeedWebError" });
    await expect(
      DataPagePictureClient.download({
        dataPageId: PAGE_ID,
        fileId: PNG_ID,
      }),
    ).rejects.toMatchObject({ name: "PicturesNeedWebError" });

    expect(prepare).not.toHaveBeenCalled();
    expect(storageFrom).not.toHaveBeenCalled();
  });

  it("skips picture copying and cleanup without touching storage", async () => {
    isDesktop.mockReturnValue(true);

    await expect(
      DataPagePictureClient.copyAll({
        from: PAGE_ID,
        to: OTHER_PAGE_ID,
        fileIds: [PNG_ID],
      }),
    ).resolves.toEqual([]);
    await DataPagePictureClient.deleteUnused(CLEANUP);
    await DataPagePictureClient.deleteAll({ dataPageId: PAGE_ID });

    expect(storageFrom).not.toHaveBeenCalled();
    expect(tableFrom).not.toHaveBeenCalled();
    expect(UploadsInProgress.hasAny()).toBe(false);
  });
});
