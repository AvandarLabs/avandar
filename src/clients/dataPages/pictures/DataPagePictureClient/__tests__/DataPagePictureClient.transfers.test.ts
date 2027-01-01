/** Covers upload and copy, including retries and account changes. */
import { StorageApiError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import { Logger } from "@/utils/Logger";
import {
  ACCOUNT_ID,
  CHOSEN,
  JPEG_ID,
  OTHER_PAGE_ID,
  OTHER_SESSION,
  PAGE_ID,
  PNG_ID,
  PREPARED,
  REDRAWN,
  WEBP_ID,
  DataPagePictureClient,
  PictureStorageMocks,
  resetPictureStorageMocks,
} from "./DataPagePictureClient.fixtures";
import type { PictureFiles } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";

const { bucket, storageFrom, prepare, getCurrentSession } = PictureStorageMocks;

beforeEach(resetPictureStorageMocks);
afterEach(() => {
  vi.restoreAllMocks();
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
  it("logs the original session error and reports all pictures missing", async () => {
    const error = new Error("Session lookup failed");
    const log = vi.spyOn(Logger, "error").mockImplementation(() => {});
    getCurrentSession.mockRejectedValueOnce(error);

    await expect(
      DataPagePictureClient.copyAll({
        from: PAGE_ID,
        to: OTHER_PAGE_ID,
        fileIds: [PNG_ID, JPEG_ID],
      }),
    ).resolves.toEqual([PNG_ID, JPEG_ID]);
    expect(storageFrom).not.toHaveBeenCalled();
    expect(log.mock.calls[0]?.[0]).toBe(error);
  });

  it("logs the original storage setup error and reports all pictures missing", async () => {
    const error = new Error("Storage setup failed");
    const log = vi.spyOn(Logger, "error").mockImplementation(() => {});
    bucket.setHeader.mockImplementationOnce(() => {
      throw error;
    });

    await expect(
      DataPagePictureClient.copyAll({
        from: PAGE_ID,
        to: OTHER_PAGE_ID,
        fileIds: [PNG_ID, JPEG_ID],
      }),
    ).resolves.toEqual([PNG_ID, JPEG_ID]);
    expect(bucket.copy).not.toHaveBeenCalled();
    expect(log.mock.calls[0]?.[0]).toBe(error);
  });

  it("logs the original errors from both attempts and reports the picture missing", async () => {
    const firstError = new Error("Copy failed");
    const retryError = new Error("Retry failed");
    const log = vi.spyOn(Logger, "error").mockImplementation(() => {});
    bucket.copy
      .mockRejectedValueOnce(firstError)
      .mockRejectedValueOnce(retryError);

    await expect(
      DataPagePictureClient.copyAll({
        from: PAGE_ID,
        to: OTHER_PAGE_ID,
        fileIds: [PNG_ID],
      }),
    ).resolves.toEqual([PNG_ID]);
    expect(bucket.copy).toHaveBeenCalledTimes(2);
    expect(log.mock.calls[0]?.[0]).toBe(firstError);
    expect(log.mock.calls[1]?.[0]).toBe(retryError);
  });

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
