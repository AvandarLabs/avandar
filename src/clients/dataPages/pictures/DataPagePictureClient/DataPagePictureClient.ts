import { isDefined, promiseMapSequential, prop } from "@avandar/utils";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { isDesktop } from "$/platform/isDesktop";
import { PictureFiles } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { PictureRefusal } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";

export type { PictureRefusal };

type ListedFile = { name: string; created_at: string | null };

type DeleteUnusedOptions = {
  dataPageId: DataPage.Id;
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

function _getBucket(): ReturnType<AvaSupabaseDBClient["storage"]["from"]> {
  return AvaSupabase.db()
    .storage.from(DataPagePictures.BUCKET)
    .throwOnError();
}

async function _upload(
  options: Readonly<{ dataPageId: DataPage.Id; file: Blob }>,
): Promise<
  | { status: "stored"; fileId: string; width: number; height: number }
  | { status: "refused"; reason: PictureRefusal }
> {
  if (isDesktop()) {
    throw new PicturesNeedWebError();
  }
  const { dataPageId, file } = options;
  const prepared = await PictureFiles.prepare(file);
  if (prepared.status === "refused") {
    return prepared;
  }
  const { blob, type, width, height } = prepared.picture;
  const fileId = DataPagePictures.makeFileId(type);
  const path = DataPagePictures.getDraftPath({ dataPageId, fileId });
  await _getBucket().upload(path, blob, { contentType: type, upsert: false });
  return { status: "stored", fileId, width, height };
}

async function _download(
  options: Readonly<{ dataPageId: DataPage.Id; fileId: string }>,
): Promise<Blob> {
  if (isDesktop()) {
    throw new PicturesNeedWebError();
  }
  const path = DataPagePictures.getDraftPath(options);
  const { data } = await _getBucket().download(path);
  if (data === null) {
    throw new Error("The stored picture could not be downloaded");
  }
  return data;
}

async function _copyAll(
  options: Readonly<{
    from: DataPage.Id;
    to: DataPage.Id;
    fileIds: readonly string[];
  }>,
): Promise<string[]> {
  if (isDesktop()) {
    return [];
  }
  const { from, to, fileIds } = options;
  const copy = async (fileId: string) => {
    try {
      const fromPath = DataPagePictures.getDraftPath({
        dataPageId: from,
        fileId,
      });
      const toPath = DataPagePictures.getDraftPath({ dataPageId: to, fileId });
      await _getBucket().copy(fromPath, toPath);
      return undefined;
    } catch {
      return fileId;
    }
  };
  const firstPass = await promiseMapSequential(fileIds, copy);
  const retry = await promiseMapSequential(firstPass.filter(isDefined), copy);
  return retry.filter(isDefined);
}

async function _listFiles(dataPageId: DataPage.Id): Promise<ListedFile[]> {
  const bucket = _getBucket();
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

async function _removeFiles(paths: readonly string[]): Promise<void> {
  if (paths.length === 0) {
    return;
  }
  const bucket = _getBucket();
  const removeFromOffset = async (offset: number): Promise<void> => {
    const batch = paths.slice(offset, offset + REMOVE_BATCH_SIZE);
    const { data } = await bucket.remove(batch);
    // Storage can omit objects the caller lacked permission to delete.
    const removed = new Set(data?.map(prop("name")));
    if (batch.some((path) => !removed.has(path))) {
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
  options: Readonly<{ dataPageId: DataPage.Id; revision: number }>,
): Promise<boolean> {
  const { count } = await AvaSupabase.db()
    .from("data_pages__drafts")
    .select("data_page_id", { count: "exact", head: true })
    .eq("data_page_id", options.dataPageId)
    .eq("revision", options.revision)
    .throwOnError();
  return count === 1;
}

async function _deleteUnused(
  options: Readonly<DeleteUnusedOptions>,
): Promise<void> {
  const { dataPageId, storedText, revision, draftUpdatedAt } = options;
  const restCutoff = Date.now() - REST_MS;
  const isOld = (timestamp: string | null) => {
    return timestamp !== null && Date.parse(timestamp) < restCutoff;
  };
  if (isDesktop() || !isOld(draftUpdatedAt)) {
    return;
  }
  const files = (await _listFiles(dataPageId)).filter((file) => {
    return (
      DataPagePictures.isFileId(file.name) &&
      isOld(file.created_at) &&
      !storedText.includes(file.name)
    );
  });
  // The editor may have read an offline copy. HEAD always checks the server.
  if (files.length === 0 || !(await _isStillStored({ dataPageId, revision }))) {
    return;
  }
  await _removeFiles(
    files.map(({ name }) => {
      return DataPagePictures.getDraftPath({ dataPageId, fileId: name });
    }),
  );
}

async function _deleteAll(
  options: Readonly<{ dataPageId: DataPage.Id }>,
): Promise<void> {
  if (isDesktop()) {
    return;
  }
  const { dataPageId } = options;
  const files = await _listFiles(dataPageId);
  await _removeFiles(
    files.map(({ name }) => {
      return `${dataPageId}/${name}`;
    }),
  );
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

  /** Copies a page's pictures, returning the names that failed both attempts. */
  copyAll: (options: Parameters<typeof _copyAll>[0]) => {
    return UploadsInProgress.track(_copyAll(options));
  },

  /** Clears old pictures no longer named in a draft that has rested for a day. */
  deleteUnused: _deleteUnused,

  /** Clears the draft pictures before removing a page. */
  deleteAll: _deleteAll,
};
