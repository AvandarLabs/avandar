import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { expect, test as base } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { readDraft } from "./helpers/dataPageHelpers";
import { openDashboards } from "./helpers/dataPagePictureEditorHelpers";
import { listPictureNames } from "./helpers/dataPagePictureStorageHelpers";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { parseDataPageIdFromEditorUrl } from "./helpers/parseDataPageIdFromEditorUrl";
import { deleteDataPagesByIds, seedDataPage } from "./helpers/seedDataPage";
import { seedDatasetForMap } from "./helpers/seedDatasetForMap";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import { createSupabaseAdminClient, getWorkspaceIdBySlug } from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { E2EWorkerCredentials } from "./fixtures/e2e.fixture";
import type { Locator, Page } from "@playwright/test";

export { expect };

export const BODY = "Our community raised funds for three clinics.";
export const PICTURE_ALT = "Clinic outreach photograph";
export const LOGO_ALT = "Clinic campaign logo";
export const DONOR_REPORT = "Donor report";
const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4ULAAAAPEAdENQVE4AAAAAElFTkSuQmCC",
  "base64",
);

export type ListFixtures = {
  admin: AvaSupabaseDBClient;
  workspaceId: string;
  workspaceSlug: string;
  ownerEmail: string;
  pageIds: Set<string>;
  datasetIds: Set<string>;
};

type DraftSeed = {
  title: string;
  type?: DataPageType;
  document?: DataPageDocument.T;
  published?: boolean;
};

export const test = base.extend<{ listFixtures: ListFixtures }>({
  listFixtures: async ({ e2eWorkerDb }, use) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: workspaceSlug });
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
        await deletePages(fixtures, [...fixtures.pageIds]);
      } finally {
        await Promise.all([...fixtures.datasetIds].map((datasetId) => {
          return deleteDatasetFixture({ admin, datasetId, workspaceId });
        }));
      }
    }
  },
});

export async function seedDraft(fixtures: ListFixtures, seed: DraftSeed): Promise<string> {
  const { admin } = fixtures;
  const id = await seedDataPage({
    ...fixtures,
    name: seed.title,
    ...(seed.published
      ? { visibility: "workspace" as const, snapshotRevision: crypto.randomUUID() }
      : { visibility: "draft" as const }),
  });
  fixtures.pageIds.add(id);
  await admin.from("data_pages").update({ page_type: seed.type ?? "blank" })
    .eq("id", id).throwOnError();
  await admin.from("data_pages__drafts").insert({
    data_page_id: id,
    document: DataPageDocument.toJson(seed.document ?? {
      ...DataPageDocument.makeEmpty(),
      header: { title: seed.title },
    }),
    revision: 1,
  }).throwOnError();
  return id;
}

export async function seedIllustratedReport(
  fixtures: ListFixtures,
  title: string,
  withLogo = false,
): Promise<string> {
  const picture = { fileId: DataPagePictures.makeFileId("image/png") };
  const logo = withLogo
    ? { picture: { fileId: DataPagePictures.makeFileId("image/png") }, alt: LOGO_ALT }
    : undefined;
  const empty = DataPageDocument.makeEmpty();
  const id = await seedDraft(fixtures, {
    title,
    type: "donor_report",
    document: {
      ...empty,
      header: { title, logo },
      style: { ...empty.style, width: "narrow" },
      blocks: [
        { id: crypto.randomUUID(), type: "paragraph", content: [{ type: "text", text: BODY }] },
        { id: crypto.randomUUID(), type: "image", picture, alt: PICTURE_ALT, width: 1, height: 1 },
      ],
    },
  });
  const bucket = fixtures.admin.storage.from(DataPagePictures.BUCKET).throwOnError();
  await Promise.all([picture.fileId, ...(logo ? [logo.picture.fileId] : [])].map((fileId) => {
    return bucket.upload(`${id}/${fileId}`, ONE_PIXEL_PNG, { contentType: "image/png" });
  }));
  return id;
}

export async function deletePages(fixtures: ListFixtures, ids: string[]): Promise<void> {
  const { admin } = fixtures;
  try {
    await Promise.all(ids.map(async (id) => {
      const files = await listPictureNames({ admin, dataPageId: id as Parameters<typeof listPictureNames>[0]["dataPageId"] });
      if (files.length > 0) {
        await admin.storage.from(DataPagePictures.BUCKET).throwOnError()
          .remove(files.map((name) => `${id}/${name}`));
      }
    }));
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
}

export async function seedCloudDataset(fixtures: ListFixtures, name: string): Promise<string> {
  const dataset = await seedDatasetForMap({ ...fixtures, name });
  fixtures.datasetIds.add(dataset.id);
  return dataset.id;
}

export async function signInToList(page: Page, fixtures: ListFixtures, user: E2EWorkerCredentials): Promise<void> {
  await signInToDataPageWorkspace({
    page,
    options: { ...user, workspaceSlug: fixtures.workspaceSlug },
  });
  await openDashboards(page);
}

export function pageRow(page: Page, title: string): Locator {
  return page.getByRole("table").getByRole("row").filter({
    has: page.getByRole("link", { name: title, exact: true }),
  });
}

export function pageMenuTrigger(page: Page, title: string): Locator {
  return pageRow(page, title).getByRole("button", { name: `More for ${title}` });
}

export async function openPageRow(page: Page, title: string): Promise<void> {
  await pageRow(page, title).getByRole("link", { name: title, exact: true }).click();
}

export async function filterToDonorReports(page: Page): Promise<void> {
  await page.getByRole("combobox", { name: "Type", exact: true }).click();
  await page.getByRole("option", { name: /^Donor report \(/ }).click();
}

export async function copyFromList(page: Page, fixtures: ListFixtures, title: string): Promise<string> {
  await pageMenuTrigger(page, title).click();
  const [response] = await Promise.all([
    page.waitForResponse((reply) => reply.url().endsWith("/rpc/rpc_data_pages__create_copy")),
    page.getByRole("menuitem", { name: "Make a copy" }).click(),
  ]);
  expect(response.ok()).toBe(true);
  const id: unknown = await response.json();
  if (typeof id !== "string") {
    throw new Error("Copy returned no page ID");
  }
  fixtures.pageIds.add(id);
  await expect(page).toHaveURL((url) => parseDataPageIdFromEditorUrl(url.href) === id, { timeout: LONG_WAIT });
  return id;
}

export function editorId(page: Page): string {
  const id = parseDataPageIdFromEditorUrl(page.url());
  if (id === undefined) {
    throw new Error("The editor has no page ID");
  }
  return id;
}

export async function openEditorInNewTab(
  page: Page,
  fixtures: ListFixtures,
  id: string,
  run: (tab: Page) => Promise<void>,
): Promise<void> {
  const tab = await page.context().newPage();
  try {
    await tab.goto(`/${fixtures.workspaceSlug}/dashboards/edit/${id}`);
    await expect(tab.getByLabel("Page content")).toBeVisible({ timeout: LONG_WAIT });
    await run(tab);
  } finally {
    await tab.close();
  }
}

export async function expectPicture(page: Page, alt: string): Promise<void> {
  await expect.poll(async () => {
    return page.getByRole("img", { name: alt, exact: true }).evaluateAll((images) => {
      return images.map((image) => (image as HTMLImageElement).naturalWidth);
    });
  }, { timeout: MEDIUM_WAIT }).toEqual([1]);
}

export async function expectSavedDraftTitle(fixtures: ListFixtures, dataPageId: string, title: string): Promise<void> {
  await expect.poll(async () => {
    return (await readDraft({ admin: fixtures.admin, dataPageId })).header.title;
  }, { timeout: MEDIUM_WAIT }).toBe(title);
}

export async function expectSaved(page: Page): Promise<void> {
  await expect(page.getByRole("paragraph").filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: MEDIUM_WAIT });
}

export async function changeType(page: Page, title: string, type: string): Promise<void> {
  await pageMenuTrigger(page, title).click();
  await page.getByRole("menuitem", { name: "Change type" }).click();
  await page.getByRole("menuitemradio", { name: type, exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: `Type changed to ${type}` })).toHaveCount(1);
}

export async function recordConflicts(editor: Page): Promise<void> {
  await editor.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (document.body.innerText.includes("This page was changed in another tab or on another device.")) {
        document.documentElement.setAttribute("data-list-test-conflict", "true");
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
}
