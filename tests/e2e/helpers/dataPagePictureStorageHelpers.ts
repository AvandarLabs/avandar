import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { expect } from "../fixtures/e2e.fixture";
import { readDraft } from "./dataPageHelpers";
import {
  createE2ESupabaseViewerClient,
  getSupabaseAnonKeyFromEnv,
} from "./supabase";
import { MEDIUM_WAIT } from "./timeouts";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { E2EWorkerCredentials } from "../fixtures/e2e.fixture";
import type { APIRequestContext } from "@playwright/test";

type PrivatePictureDownloadOptions = {
  request: APIRequestContext;
  publicUrl: string;
  editor: E2EWorkerCredentials;
  viewer: E2EWorkerCredentials;
  outsider: E2EWorkerCredentials;
};

async function _getStorageToken(
  credentials: E2EWorkerCredentials,
): Promise<string> {
  const client = await createE2ESupabaseViewerClient(credentials);
  const {
    data: { session },
    error,
  } = await client.auth.getSession();
  if (!session || error) {
    throw error ?? new Error("Missing Storage session");
  }
  return session.access_token;
}

/** Checks the private download endpoint with editor and non-editor requests. */
export async function expectPrivatePictureDownload(
  options: Readonly<PrivatePictureDownloadOptions>,
): Promise<void> {
  const { request, publicUrl, editor, viewer, outsider } = options;
  const storageUrl = publicUrl.replace("/object/public/", "/object/");
  const apiKey = getSupabaseAnonKeyFromEnv();

  const editorToken = await _getStorageToken(editor);
  const allowed = await request.get(storageUrl, {
    headers: { apikey: apiKey, Authorization: `Bearer ${editorToken}` },
  });
  expect(allowed.status()).toBe(200);
  expect(allowed.headers()["content-type"]).toMatch(/^image\//);
  const bytes = await allowed.body();
  const viewerToken = await _getStorageToken(viewer);
  const outsiderToken = await _getStorageToken(outsider);
  const deniedRequests = await Promise.all([
    request.get(storageUrl, {
      headers: { apikey: apiKey, Authorization: `Bearer ${viewerToken}` },
    }),
    request.get(storageUrl, {
      headers: { apikey: apiKey, Authorization: `Bearer ${outsiderToken}` },
    }),
    request.get(storageUrl, {
      headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}` },
    }),
    request.get(publicUrl),
  ]);
  await Promise.all(
    deniedRequests.map(async (response) => {
      expect([400, 404]).toContain(response.status());
      expect(response.headers()["content-type"]).not.toMatch(/^image\//);
      expect(await response.body()).not.toEqual(bytes);
    }),
  );
}

/** Lists the stored picture names for a draft and its cleanup. */
export async function listPictureNames({
  admin,
  dataPageId,
}: Readonly<{ admin: AvaSupabaseDBClient; dataPageId: DataPage.Id }>): Promise<
  string[]
> {
  const { data } = await admin.storage
    .from(DataPagePictures.BUCKET)
    .throwOnError()
    .list(dataPageId, { sortBy: { column: "name", order: "asc" } });
  return (
    data?.map(({ name }) => {
      return name;
    }) ?? []
  );
}

/** Reads stored picture references from the persisted draft. */
export function getPictureFileIds(document: DataPageDocument.T): string[] {
  return DataPageDocument.getPictures(document).flatMap(({ picture }) => {
    return "fileId" in picture ? [picture.fileId] : [];
  });
}

/** Waits for the draft to reference one stored picture. */
export async function waitForPictureFile({
  admin,
  dataPageId,
}: Readonly<{
  admin: AvaSupabaseDBClient;
  dataPageId: DataPage.Id;
}>): Promise<string> {
  const readFiles = async () => {
    return getPictureFileIds(await readDraft({ admin, dataPageId }));
  };
  await expect.poll(readFiles, { timeout: MEDIUM_WAIT }).toHaveLength(1);
  return (await readFiles())[0]!;
}
