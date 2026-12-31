import { prop } from "@avandar/utils";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { isDesktop } from "$/platform/isDesktop";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { copyDataPagePictures } from "@/clients/dataPages/pictures/DataPagePictureClient/copyDataPagePictures";
import { getDataPagePictureBucket } from "@/clients/dataPages/pictures/DataPagePictureClient/getDataPagePictureBucket";
import { PictureFiles } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureBucket } from "@/clients/dataPages/pictures/DataPagePictureClient/getDataPagePictureBucket";
import type { PictureRefusal } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";

export type { PictureRefusal };

type ListedFile = { name: string; created_at: string | null };
type UploadResult =
  | { status: "stored"; fileId: string; width: number; height: number }
  | { status: "refused"; reason: PictureRefusal };

type DeleteUnusedOptions = {
  dataPageId: DataPage.Id;
  expectedAccountId: User.Id;
  storedText: string;
  revision: number;
  draftUpdatedAt: string;
};

const REST_MS = 24 * 60 * 60 * 1000;
const LIST_PAGE_SIZE = 100;
const REMOVE_BATCH_SIZE = 1000;

/** Signals that draft pictures require the web app's storage session. */
export class PicturesNeedWebError extends Error {
  constructor() {
    super("Draft pictures require the web app");
    this.name = "PicturesNeedWebError";
  }
}

async function _upload(
  options: Readonly<{
    dataPageId: DataPage.Id;
    file: Blob;
    expectedAccountId?: User.Id;
  }>,
): Promise<UploadResult> {
  if (isDesktop()) {
    throw new PicturesNeedWebError();
  }
  const { dataPageId, file, expectedAccountId } = options;
  const session = await AuthClient.getCurrentSession();
  if (
    !session ||
    (expectedAccountId !== undefined && session.user.id !== expectedAccountId)
  ) {
    throw new Error("The picture's account is no longer signed in");
  }
  const prepared = await PictureFiles.prepare(file);
  if (prepared.status === "refused") {
    return prepared;
  }
  const { blob, type, width, height } = prepared.picture;
  const fileId = DataPagePictures.makeFileId(type);
  const path = DataPagePictures.getDraftPath({ dataPageId, fileId });
  if ((await AuthClient.getCurrentSession())?.user.id !== session.user.id) {
    throw new Error("The picture's account is no longer signed in");
  }
  const bucket = getDataPagePictureBucket().setHeader(
    "Authorization",
    `Bearer ${session.access_token}`,
  );
  await bucket.upload(path, blob, { contentType: type, upsert: false });
  return { status: "stored", fileId, width, height };
}

async function _download(
  options: Readonly<{
    dataPageId: DataPage.Id;
    fileId: string;
    expectedAccountId?: User.Id;
  }>,
): Promise<Blob> {
  if (isDesktop()) {
    throw new PicturesNeedWebError();
  }
  const path = DataPagePictures.getDraftPath(options);
  let bucket = getDataPagePictureBucket();
  if (options.expectedAccountId !== undefined) {
    const session = await AuthClient.getCurrentSession();
    if (session?.user.id !== options.expectedAccountId) {
      throw new Error("The picture's account is no longer signed in");
    }
    bucket = bucket.setHeader(
      "Authorization",
      `Bearer ${session.access_token}`,
    );
  }
  const { data } = await bucket.download(path);
  if (data === null) {
    throw new Error("The stored picture could not be downloaded");
  }
  return data;
}

async function _listFiles(
  options: Readonly<{ bucket: PictureBucket; dataPageId: DataPage.Id }>,
): Promise<ListedFile[]> {
  const { bucket, dataPageId } = options;
  const files: ListedFile[] = [];
  const listFromOffset = async (offset: number): Promise<void> => {
    const { data } = await bucket.list(dataPageId, {
      limit: LIST_PAGE_SIZE,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (data === null) {
      return;
    }
    files.push(...data);
    if (data.length === LIST_PAGE_SIZE) {
      await listFromOffset(offset + LIST_PAGE_SIZE);
    }
  };
  await listFromOffset(0);
  return files;
}

async function _removeFiles(
  options: Readonly<{
    bucket: PictureBucket;
    paths: readonly string[];
    canRemove?: () => Promise<boolean>;
  }>,
): Promise<void> {
  const { bucket, paths, canRemove } = options;
  if (paths.length === 0) {
    return;
  }
  const removeFromOffset = async (offset: number): Promise<void> => {
    if (canRemove && !(await canRemove())) {
      return;
    }
    const batch = paths.slice(offset, offset + REMOVE_BATCH_SIZE);
    const { data } = await bucket.remove(batch);
    // Storage can omit objects the caller lacked permission to delete.
    const removed = new Set(data?.map(prop("name")));
    if (
      batch.some((path) => {
        return !removed.has(path);
      })
    ) {
      throw new Error("Some data page pictures could not be removed");
    }
    const nextOffset = offset + REMOVE_BATCH_SIZE;
    if (nextOffset < paths.length) {
      await removeFromOffset(nextOffset);
    }
  };
  await removeFromOffset(0);
}

async function _isStillStored(
  options: Readonly<{
    dataPageId: DataPage.Id;
    revision: number;
    authorization: string;
  }>,
): Promise<boolean> {
  const { count } = await AvaSupabase.db()
    .from("data_pages__drafts")
    .select("data_page_id", { count: "exact", head: true })
    .eq("data_page_id", options.dataPageId)
    .eq("revision", options.revision)
    .setHeader("Authorization", options.authorization)
    .throwOnError();
  return count === 1;
}

function _isOld({
  timestamp,
  restCutoff,
}: Readonly<{ timestamp: string | null; restCutoff: number }>): boolean {
  return timestamp !== null && Date.parse(timestamp) < restCutoff;
}

async function _listUnusedFiles(
  options: Readonly<{
    bucket: PictureBucket;
    dataPageId: DataPage.Id;
    storedText: string;
    restCutoff: number;
  }>,
): Promise<ListedFile[]> {
  const { bucket, dataPageId, storedText, restCutoff } = options;
  return (await _listFiles({ bucket, dataPageId })).filter((file) => {
    return (
      DataPagePictures.isFileId(file.name) &&
      _isOld({ timestamp: file.created_at, restCutoff }) &&
      !storedText.includes(file.name)
    );
  });
}

async function _deleteUnused(
  options: Readonly<DeleteUnusedOptions>,
): Promise<void> {
  const { dataPageId, expectedAccountId } = options;
  const { storedText, revision, draftUpdatedAt } = options;
  // These checks skip unnecessary requests. Storage checks both ages and the
  // current draft under locks using the database clock.
  const restCutoff = Date.now() - REST_MS;
  if (isDesktop() || !_isOld({ timestamp: draftUpdatedAt, restCutoff })) {
    return;
  }
  const session = await AuthClient.getCurrentSession();
  if (session?.user.id !== expectedAccountId) {
    return;
  }
  // The SDK's shared client can switch sessions while a request is pending.
  const authorization = `Bearer ${session.access_token}`;
  const bucket = getDataPagePictureBucket().setHeader(
    "Authorization",
    authorization,
  );
  const isCurrentAccount = async () => {
    const currentSession = await AuthClient.getCurrentSession();
    return currentSession?.user.id === expectedAccountId;
  };
  const files = await _listUnusedFiles({
    bucket,
    dataPageId,
    storedText,
    restCutoff,
  });
  // The editor may have read an offline copy. HEAD always checks the server.
  if (
    files.length === 0 ||
    !(await isCurrentAccount()) ||
    !(await _isStillStored({ dataPageId, revision, authorization }))
  ) {
    return;
  }
  await _removeFiles({
    bucket,
    canRemove: isCurrentAccount,
    paths: files.map(({ name }) => {
      return DataPagePictures.getDraftPath({ dataPageId, fileId: name });
    }),
  });
}

async function _deleteAll(
  options: Readonly<{ dataPageId: DataPage.Id; claimRevision: string }>,
): Promise<void> {
  if (isDesktop()) {
    return;
  }
  const { dataPageId, claimRevision } = options;
  const bucket = getDataPagePictureBucket();
  const files = await _listFiles({ bucket, dataPageId });
  await _removeFiles({
    // Storage forwards this CORS-supported header to its database session.
    bucket: bucket.setHeader(
      "x-client-info",
      `avandar-data-page-picture-delete/${dataPageId}/${claimRevision}`,
    ),
    paths: files.map(({ name }) => {
      return `${dataPageId}/${name}`;
    }),
  });
}

/**
 * Manages private draft pictures, for example when an author chooses a file
 * or makes a copy of a data page.
 */
export const DataPagePictureClient = {
  /** Redraws and stores a chosen picture, or reports why it was refused. */
  upload: (options: Parameters<typeof _upload>[0]): Promise<UploadResult> => {
    return UploadsInProgress.track(_upload(options));
  },

  /** Downloads a draft picture for display or publication. */
  download: _download,

  /**
   * Copies a page's pictures for the initiating account and returns the missing
   * names.
   */
  copyAll: (
    options: Parameters<typeof copyDataPagePictures>[0],
  ): Promise<string[]> => {
    return UploadsInProgress.track(copyDataPagePictures(options));
  },

  /**
   * Clears old pictures no longer named in a draft that has rested for a day.
   */
  deleteUnused: _deleteUnused,

  /** Clears the draft pictures for a claimed page deletion. */
  deleteAll: _deleteAll,
};
