import { isDefined, promiseMapSequential } from "@avandar/utils";
import { StorageApiError } from "@supabase/supabase-js";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { isDesktop } from "$/platform/isDesktop";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { getDataPagePictureBucket } from "@/clients/dataPages/pictures/DataPagePictureClient/getDataPagePictureBucket";
import { Logger } from "@/utils/Logger";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureBucket } from "@/clients/dataPages/pictures/DataPagePictureClient/getDataPagePictureBucket";

type CopyContext = {
  bucket: PictureBucket;
  isCurrentAccount: () => Promise<boolean>;
};

type CopyPictureOptions = {
  context: CopyContext;
  from: DataPage.Id;
  to: DataPage.Id;
  fileId: string;
  isRetry: boolean;
};

function _getCopySession(): ReturnType<typeof AuthClient.getCurrentSession> {
  return AuthClient.getCurrentSession().catch((error: unknown) => {
    Logger.error(error, { devMsg: "Picture copy session lookup failed" });
    return undefined;
  });
}

async function _getCopyContext(
  expectedAccountId: User.Id | undefined,
): Promise<CopyContext | undefined> {
  const session = await _getCopySession();
  if (
    session === undefined ||
    (expectedAccountId !== undefined && session.user.id !== expectedAccountId)
  ) {
    return undefined;
  }
  const accountId = session.user.id;
  let bucket: PictureBucket;
  try {
    // The shared SDK client may change sessions while a copy is in flight.
    bucket = getDataPagePictureBucket().setHeader(
      "Authorization",
      `Bearer ${session.access_token}`,
    );
  } catch (error) {
    Logger.error(error, { devMsg: "Picture copy storage could not be opened" });
    return undefined;
  }
  let stillSignedIn = true;
  const isCurrentAccount = async () => {
    if (stillSignedIn) {
      stillSignedIn = (await _getCopySession())?.user.id === accountId;
    }
    return stillSignedIn;
  };
  return { bucket, isCurrentAccount };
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

async function _copyPicture(
  options: Readonly<CopyPictureOptions>,
): Promise<string | undefined> {
  const { context, from, to, fileId, isRetry } = options;
  const { bucket, isCurrentAccount } = context;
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
      if (!isRetry || !_isCopyConflict(error) || !(await isCurrentAccount())) {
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
  } catch (error) {
    Logger.error(error, { devMsg: "A picture could not be copied" });
    return fileId;
  }
}

/** Copies draft pictures for the initiating account and returns missing IDs. */
export async function copyDataPagePictures(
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
  const context = await _getCopyContext(expectedAccountId);
  if (context === undefined) {
    return [...fileIds];
  }
  const copyOptions = { context, from, to };
  const firstPass = await promiseMapSequential(fileIds, (fileId) => {
    return _copyPicture({ ...copyOptions, fileId, isRetry: false });
  });
  const retry = await promiseMapSequential(
    firstPass.filter(isDefined),
    (fileId) => {
      return _copyPicture({ ...copyOptions, fileId, isRetry: true });
    },
  );
  return retry.filter(isDefined);
}
