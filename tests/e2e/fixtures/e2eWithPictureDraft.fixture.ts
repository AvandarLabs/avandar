import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { seedDataPageWithDraft } from "../helpers/dataPageHelpers";
import {
  FIELD_NOTES,
  makeSmallPicture,
  openDashboards,
  openPictureDraft,
  PAGE_TITLE,
} from "../helpers/dataPagePictureEditorHelpers";
import { listPictureNames } from "../helpers/dataPagePictureStorageHelpers";
import { deleteDataPagesByIds } from "../helpers/seedDataPage";
import { signInToDataPageWorkspace } from "../helpers/signInToDataPageWorkspace";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "../helpers/supabaseAdminClient";
import {
  expect,
  test as viewerTest,
} from "./e2eWithGlobalViewerMembership.fixture";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { Page } from "@playwright/test";

export { expect };

/** Default draft block for picture scenarios that preserve body text. */
export const BODY_PARAGRAPH: DataPageDocument.Block = {
  type: "paragraph",
  id: "00000000-0000-4000-8000-000000000001",
  content: [{ type: "text", text: FIELD_NOTES }],
};

type PictureDraft = {
  admin: AvaSupabaseDBClient;
  workspaceId: string;
  seed: (blocks?: DataPageDocument.Block[]) => Promise<DataPage.Id>;
  open: (dataPageId: DataPage.Id) => Promise<void>;
};

async function _deletePictureDrafts({
  admin,
  dataPageIds,
}: Readonly<{
  admin: AvaSupabaseDBClient;
  dataPageIds: DataPage.Id[];
}>): Promise<void> {
  try {
    await Promise.all(
      dataPageIds.map(async (id) => {
        const files = await listPictureNames({ admin, dataPageId: id });
        if (files.length > 0) {
          const paths = files.map((name) => {
            return `${id}/${name}`;
          });
          await admin.storage
            .from(DataPagePictures.BUCKET)
            .throwOnError()
            .remove(paths);
        }
      }),
    );
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds });
  }
}

async function _uploadOfflineFixturePictures({
  page,
  admin,
  dataPageId,
  fileIds,
}: Readonly<{
  page: Page;
  admin: AvaSupabaseDBClient;
  dataPageId: DataPage.Id;
  fileIds: readonly string[];
}>): Promise<void> {
  const file = await makeSmallPicture({ page, width: 31, color: "red" });
  const bucket = admin.storage.from(DataPagePictures.BUCKET).throwOnError();
  await Promise.all(
    fileIds.map(async (fileId) => {
      await bucket.upload(
        DataPagePictures.getDraftPath({ dataPageId, fileId }),
        file.buffer,
        { contentType: file.mimeType },
      );
    }),
  );
}

/** Seeds the offline scenario with two pictures, one with alt text. */
export async function seedOfflinePictureDraft({
  page,
  pictureDraft,
  alt,
}: Readonly<{
  page: Page;
  pictureDraft: PictureDraft;
  alt: string;
}>): Promise<DataPage.Id> {
  const { admin } = pictureDraft;
  const described = DataPagePictures.makeFileId("image/png");
  const undescribed = DataPagePictures.makeFileId("image/png");
  const dataPageId = await pictureDraft.seed([
    BODY_PARAGRAPH,
    {
      type: "image",
      id: crypto.randomUUID(),
      picture: { fileId: described },
      alt,
      width: 31,
      height: 20,
    },
    {
      type: "image",
      id: crypto.randomUUID(),
      picture: { fileId: undescribed },
      alt: "",
      width: 31,
      height: 20,
    },
  ]);
  await _uploadOfflineFixturePictures({
    page,
    admin,
    dataPageId,
    fileIds: [described, undescribed],
  });
  return dataPageId;
}

/** Provides seeded drafts and removes their stored pictures after use. */
export const test = viewerTest.extend<{ pictureDraft: PictureDraft }>({
  pictureDraft: async ({ page, e2eWorkerDb }, use) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const dataPageIds: DataPage.Id[] = [];
    try {
      await use({
        admin,
        workspaceId,
        seed: async (blocks = [BODY_PARAGRAPH]) => {
          const id = (await seedDataPageWithDraft({
            admin,
            workspaceId,
            ownerEmail: primaryUser.email,
            document: {
              ...DataPageDocument.makeEmpty(),
              header: { title: PAGE_TITLE },
              blocks,
            },
          })) as DataPage.Id;
          dataPageIds.push(id);
          return id;
        },
        open: async (dataPageId) => {
          await signInToDataPageWorkspace({
            page,
            options: { ...primaryUser, workspaceSlug },
          });
          await openDashboards(page);
          await openPictureDraft({ page, dataPageId });
        },
      });
    } finally {
      await _deletePictureDrafts({ admin, dataPageIds });
    }
  },
});
