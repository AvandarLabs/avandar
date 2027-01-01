import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import {
  expect,
  test as base,
} from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { readDraft } from "./helpers/dataPageHelpers";
import { listPictureNames } from "./helpers/dataPagePictureStorageHelpers";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteDataPagesByIds, seedDataPage } from "./helpers/seedDataPage";
import { seedDatasetForMap } from "./helpers/seedDatasetForMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

export { expect };

/** Text saved in the illustrated report. */
export const BODY = "Our community raised funds for three clinics.";
/** Accessible name for the report picture. */
export const PICTURE_ALT = "Clinic outreach photograph";
/** Accessible name for the report logo. */
export const LOGO_ALT = "Clinic campaign logo";
/** Display name of the report type. */
export const DONOR_REPORT = "Donor report";
const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4ULAAAAPEAdENQVE4AAAAAElFTkSuQmCC",
  "base64",
);

/** Workspace and fixture records owned by a page-list test. */
export type ListFixtures = {
  admin: AvaSupabaseDBClient;
  workspaceId: string;
  workspaceSlug: string;
  ownerEmail: string;
  pageIds: Set<string>;
  datasetIds: Set<string>;
};

/** Page-list test with automatic workspace fixture cleanup. */
export const test = base.extend<{ listFixtures: ListFixtures }>({
  listFixtures: async ({ e2eWorkerDb }, use) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    const fixtures: ListFixtures = {
      admin,
      workspaceId,
      workspaceSlug,
      ownerEmail: primaryUser.email,
      pageIds: new Set(),
      datasetIds: new Set(),
    };
    try {
      await use(fixtures);
    } finally {
      try {
        await deletePages({ fixtures, ids: [...fixtures.pageIds] });
      } finally {
        await Promise.all(
          [...fixtures.datasetIds].map((datasetId) => {
            return deleteDatasetFixture({ admin, datasetId, workspaceId });
          }),
        );
      }
    }
  },
});

/** Creates a page and its first saved draft. */
export async function seedDraft({
  fixtures,
  seed,
}: Readonly<{
  fixtures: ListFixtures;
  seed: Readonly<{
    title: string;
    type?: DataPageType;
    document?: DataPageDocument.T;
    published?: boolean;
  }>;
}>): Promise<string> {
  const { admin } = fixtures;
  const id = await seedDataPage({
    ...fixtures,
    name: seed.title,
    ...(seed.published
      ? {
          visibility: "workspace" as const,
          snapshotRevision: crypto.randomUUID(),
        }
      : { visibility: "draft" as const }),
  });
  fixtures.pageIds.add(id);
  await admin
    .from("data_pages")
    .update({ page_type: seed.type ?? "blank" })
    .eq("id", id)
    .throwOnError();
  await admin
    .from("data_pages__drafts")
    .insert({
      data_page_id: id,
      document: DataPageDocument.toJson(
        seed.document ?? {
          ...DataPageDocument.makeEmpty(),
          header: { title: seed.title },
        },
      ),
      revision: 1,
    })
    .throwOnError();
  return id;
}

async function _uploadReportPictures({
  fixtures,
  pageId,
  fileIds,
}: Readonly<{
  fixtures: ListFixtures;
  pageId: string;
  fileIds: readonly string[];
}>): Promise<void> {
  const bucket = fixtures.admin.storage
    .from(DataPagePictures.BUCKET)
    .throwOnError();
  await Promise.all(
    fileIds.map((fileId) => {
      return bucket.upload(`${pageId}/${fileId}`, ONE_PIXEL_PNG, {
        contentType: "image/png",
      });
    }),
  );
}

function _makeReportLogo(withLogo: boolean) {
  return withLogo
    ? {
        picture: { fileId: DataPagePictures.makeFileId("image/png") },
        alt: LOGO_ALT,
      }
    : undefined;
}

/** Creates a report with a picture and an optional logo. */
export async function seedIllustratedReport({
  fixtures,
  title,
  withLogo = false,
}: Readonly<{
  fixtures: ListFixtures;
  title: string;
  withLogo?: boolean;
}>): Promise<string> {
  const picture = { fileId: DataPagePictures.makeFileId("image/png") };
  const logo = _makeReportLogo(withLogo);
  const empty = DataPageDocument.makeEmpty();
  const id = await seedDraft({
    fixtures,
    seed: {
      title,
      type: "donor_report",
      document: {
        ...empty,
        header: { title, logo },
        style: { ...empty.style, width: "narrow" },
        blocks: [
          {
            id: crypto.randomUUID(),
            type: "paragraph",
            content: [{ type: "text", text: BODY }],
          },
          {
            id: crypto.randomUUID(),
            type: "image",
            picture,
            alt: PICTURE_ALT,
            width: 1,
            height: 1,
          },
        ],
      },
    },
  });
  const fileIds = logo
    ? [picture.fileId, logo.picture.fileId]
    : [picture.fileId];
  await _uploadReportPictures({ fixtures, pageId: id, fileIds });
  return id;
}

/** Removes test pages and their stored pictures. */
export async function deletePages({
  fixtures,
  ids,
}: Readonly<{ fixtures: ListFixtures; ids: string[] }>): Promise<void> {
  const { admin } = fixtures;
  try {
    await Promise.all(
      ids.map(async (id) => {
        const files = await listPictureNames({
          admin,
          dataPageId: id as Parameters<
            typeof listPictureNames
          >[0]["dataPageId"],
        });
        if (files.length > 0) {
          await admin.storage
            .from(DataPagePictures.BUCKET)
            .throwOnError()
            .remove(
              files.map((name) => {
                return `${id}/${name}`;
              }),
            );
        }
      }),
    );
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
}

/** Creates and tracks a workspace dataset. */
export async function seedCloudDataset({
  fixtures,
  name,
}: Readonly<{ fixtures: ListFixtures; name: string }>): Promise<string> {
  const dataset = await seedDatasetForMap({ ...fixtures, name });
  fixtures.datasetIds.add(dataset.id);
  return dataset.id;
}

/** Waits for the draft title to persist. */
export async function expectSavedDraftTitle({
  fixtures,
  dataPageId,
  title,
}: Readonly<{
  fixtures: ListFixtures;
  dataPageId: string;
  title: string;
}>): Promise<void> {
  await expect
    .poll(
      async () => {
        return (await readDraft({ admin: fixtures.admin, dataPageId })).header
          .title;
      },
      { timeout: MEDIUM_WAIT },
    )
    .toBe(title);
}

/** Waits for each expected phrase to reach the stored draft. */
export async function expectDraftContains({
  fixtures,
  dataPageId,
  phrases,
}: Readonly<{
  fixtures: ListFixtures;
  dataPageId: string;
  phrases: readonly string[];
}>): Promise<void> {
  await expect
    .poll(
      async () => {
        const draft = await readDraft({ admin: fixtures.admin, dataPageId });
        const text = JSON.stringify(draft);
        return phrases.filter((phrase) => {
          return text.includes(phrase);
        });
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual(phrases);
}

/** Reads the page-row fields that could otherwise account for list changes. */
export async function readListPageFacts({
  fixtures,
  ids,
}: Readonly<{ fixtures: ListFixtures; ids: string[] }>): Promise<
  Array<{ id: string; name: string; updated_at: string }>
> {
  const { data } = await fixtures.admin
    .from("data_pages")
    .select("id,name,updated_at")
    .in("id", ids)
    .order("id")
    .throwOnError();
  return data;
}

/** Reads the persisted page type independently of the editor and list. */
export async function readPageType({
  fixtures,
  id,
}: Readonly<{ fixtures: ListFixtures; id: string }>): Promise<DataPageType> {
  const { data } = await fixtures.admin
    .from("data_pages")
    .select("page_type")
    .eq("id", id)
    .single()
    .throwOnError();
  return data.page_type;
}
