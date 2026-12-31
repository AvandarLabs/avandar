/** Covers private picture sources and desktop access. */
import { beforeEach, describe, expect, it } from "vitest";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import {
  ACCOUNT_ID,
  CHOSEN,
  CLEANUP,
  DELETE_CLAIM,
  OTHER_PAGE_ID,
  OTHER_SESSION,
  PAGE_ID,
  PNG_ID,
  REDRAWN,
  DataPagePictureClient,
  PictureStorageMocks,
  resetPictureStorageMocks,
} from "./DataPagePictureClient.fixtures";
import type { User } from "$/models/User/User";

const { createDraftPictureSource } =
  await import("@/clients/dataPages/pictures/DataPagePictureSource");

const {
  bucket,
  storageFrom,
  tableFrom,
  prepare,
  isDesktop,
  getCurrentSession,
} = PictureStorageMocks;

beforeEach(resetPictureStorageMocks);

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
    await DataPagePictureClient.deleteAll(DELETE_CLAIM);

    expect(storageFrom).not.toHaveBeenCalled();
    expect(tableFrom).not.toHaveBeenCalled();
    expect(UploadsInProgress.hasAny()).toBe(false);
  });
});
