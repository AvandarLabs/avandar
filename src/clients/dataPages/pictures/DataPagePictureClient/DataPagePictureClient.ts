import { isDefined, promiseMapSequential, prop } from "@avandar/utils";
import { StorageApiError } from "@supabase/supabase-js";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { isDesktop } from "$/platform/isDesktop";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { PictureFiles } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { PictureRefusal } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";

export type { PictureRefusal };

type ListedFile = { name: string; created_at: string | null };
type PictureBucket = ReturnType<AvaSupabaseDBClient["storage"]["from"]>;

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

function _getBucket(): PictureBucket {
  return AvaSupabase.db().storage.from(DataPagePictures.BUCKET).throwOnError();
}

async function _upload(
  options: Readonly<{
    dataPageId: DataPage.Id;
    file: Blob;
    expectedAccountId?: User.Id;
  }>,
): Promise<
  | { status: "stored"; fileId: string; width: number; height: number }
  | { status: "refused"; reason: PictureRefusal }
> {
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
  const bucket = _getBucket().setHeader(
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
  let bucket = _getBucket();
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

function _isCopyConflict(error: unknown): boolean {
  return (
    error instanceof StorageApiError &&
    (error.status === 409 ||
      String(error.statusCode) === "409" ||
      error.code === "ResourceAlreadyExists" ||
      error.code === "Duplicate")
  );
}

async function _copyAll(
  options: Readonly<{
    from: DataPage.Id;
    to: DataPage.Id;
    fileIds: readonly string[];
    expectedAccountId?: User.Id;
  }>,
): Promise<string[]> {
  const { from, to, fileIds, expectedAccountId } = options;
  if (isDesktop() || fileIds.length === 0) {
    return [];
  }
  const getSession = () => {
    return AuthClient.getCurrentSession().catch(() => {
      return undefined;
    });
  };
  const session = await getSession();
  if (
    session === undefined ||
    (expectedAccountId !== undefined && session.user.id !== expectedAccountId)
  ) {
    return [...fileIds];
  }
  const accountId = session.user.id;
  let bucket: PictureBucket;
  try {
    // The shared SDK client may change sessions while a copy is in flight.
    bucket = _getBucket().setHeader(
      "Authorization",
      `Bearer ${session.access_token}`,
    );
  } catch {
    return [...fileIds];
  }
  let stillSignedIn = true;
  const isCurrentAccount = async () => {
    if (stillSignedIn) {
      stillSignedIn = (await getSession())?.user.id === accountId;
    }
    return stillSignedIn;
  };
  const copy = async (
    copyOptions: Readonly<{ fileId: string; isRetry: boolean }>,
  ) => {
    const { fileId, isRetry } = copyOptions;
    try {
      if (!(await isCurrentAccount())) {
        return fileId;
      }
      const fromPath = DataPagePictures.getDraftPath({
        dataPageId: from,
        fileId,
      });
      const toPath = DataPagePictures.getDraftPath({ dataPageId: to, fileId });
      await bucket.copy(fromPath, toPath).catch(async (error: unknown) => {
        if (
          !isRetry ||
          !_isCopyConflict(error) ||
          !(await isCurrentAccount())
        ) {
          throw error;
        }
        // The first copy may have stored the immutable destination before
        // its response was lost.
        const { data, error: lookupError } = await bucket.exists(toPath);
        if (!data || lookupError !== null) {
          throw error;
        }
      });
      return undefined;
    } catch {
      return fileId;
    }
  };
  const firstPass = await promiseMapSequential(fileIds, (fileId) => {
    return copy({ fileId, isRetry: false });
  });
  const retry = await promiseMapSequential(
    firstPass.filter(isDefined),
    (fileId) => {
      return copy({ fileId, isRetry: true });
    },
  );
  return retry.filter(isDefined);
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

async function _deleteUnused(
  options: Readonly<DeleteUnusedOptions>,
): Promise<void> {
  const {
    dataPageId,
    expectedAccountId,
    storedText,
    revision,
    draftUpdatedAt,
  } = options;
  const restCutoff = Date.now() - REST_MS;
  const isOld = (timestamp: string | null) => {
    return timestamp !== null && Date.parse(timestamp) < restCutoff;
  };
  if (isDesktop() || !isOld(draftUpdatedAt)) {
    return;
  }
  const session = await AuthClient.getCurrentSession();
  if (session?.user.id !== expectedAccountId) {
    return;
  }
  // The SDK's shared client can switch sessions while a request is pending.
  const authorization = `Bearer ${session.access_token}`;
  const bucket = _getBucket().setHeader("Authorization", authorization);
  const isCurrentAccount = async () => {
    return (
      (await AuthClient.getCurrentSession())?.user.id === expectedAccountId
    );
  };
  const files = (await _listFiles({ bucket, dataPageId })).filter((file) => {
    return (
      DataPagePictures.isFileId(file.name) &&
      isOld(file.created_at) &&
      !storedText.includes(file.name)
    );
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
  options: Readonly<{ dataPageId: DataPage.Id }>,
): Promise<void> {
  if (isDesktop()) {
    return;
  }
  const { dataPageId } = options;
  const bucket = _getBucket();
  const files = await _listFiles({ bucket, dataPageId });
  await _removeFiles({
    bucket,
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
  upload: (options: Parameters<typeof _upload>[0]) => {
    return UploadsInProgress.track(_upload(options));
  },

  /** Downloads a draft picture for display or publication. */
  download: _download,

  /**
   * Copies a page's pictures for the initiating account and returns the missing
   * names.
   */
  copyAll: (options: Parameters<typeof _copyAll>[0]) => {
    return UploadsInProgress.track(_copyAll(options));
  },

  /**
   * Clears old pictures no longer named in a draft that has rested for a day.
   */
  deleteUnused: _deleteUnused,

  /** Clears the draft pictures before removing a page. */
  deleteAll: _deleteAll,
};
