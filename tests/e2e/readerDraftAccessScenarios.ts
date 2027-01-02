import { signInAtPath } from "./dataPagePublicLinkTestHelpers";
import { expect } from "./fixtures/e2e.fixture";
import { seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { deleteDataPagesByIds, seedDataPage } from "./helpers/seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import { makeEmptyDraftDocument } from "./readerScenarioFixtures";
import {
  provisionFreshE2EWorkspaceForOwner,
  purgeE2EWorkspacesForOwner,
} from "./setup/e2eTestWorkspaceLifecycle";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { E2EGlobalViewerMembership } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import type { Browser, BrowserContext } from "@playwright/test";

type AuthorAccessOptions = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  e2eViewerMembership: E2EGlobalViewerMembership;
};

type SeedAuthorDraftOptions = Pick<
  AuthorAccessOptions,
  "e2eWorkerDb" | "e2eViewerMembership"
> & {
  resources: { id?: string };
};

async function _seedSharedAuthorDraft(
  options: Readonly<SeedAuthorDraftOptions>,
): Promise<{ id: string; secret: string }> {
  const { e2eWorkerDb, e2eViewerMembership, resources } = options;
  const { admin, workspaceId, viewerUserId } = e2eViewerMembership;
  const document = makeEmptyDraftDocument();
  const secret = "Private paragraph visible only to the author";
  document.blocks.unshift({
    type: "paragraph",
    id: "private-paragraph",
    content: [{ type: "text", text: secret }],
  });
  const id = await seedDataPage({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    name: document.header.title,
    visibility: "workspace",
    snapshotRevision: crypto.randomUUID(),
  });
  resources.id = id;
  await admin
    .from("data_pages")
    .update({ config: {} })
    .eq("id", id)
    .throwOnError();
  await admin
    .from("data_pages__drafts")
    .insert({ data_page_id: id, document, revision: 1 })
    .throwOnError();
  const { error } = await admin.from("resource_shares").insert({
    resource_type: "data_page",
    resource_id: id,
    workspace_id: workspaceId,
    principal_type: "user",
    principal_id: viewerUserId,
    role: "viewer",
  });
  if (error) {
    throw error;
  }
  return { id, secret };
}

type DraftAssertions = {
  author: BrowserContext;
  viewer: BrowserContext;
  path: string;
  secret: string;
  e2eWorkerDb: E2EWorkerDb;
};

async function _checkDraftAccess({
  author,
  viewer,
  path,
  secret,
  e2eWorkerDb,
}: Readonly<DraftAssertions>): Promise<void> {
  const authorPage = await author.newPage();
  await signInAtPath({
    page: authorPage,
    path,
    user: e2eWorkerDb.primaryUser,
  });
  await expect(authorPage.getByText(secret)).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await expect(
    authorPage.getByText(
      "Draft. Only people who can edit this page can see it.",
    ),
  ).toBeVisible();
  const viewerPage = await viewer.newPage();
  const responses: Array<Promise<string>> = [];
  viewerPage.on("response", (response) => {
    responses.push(
      response.text().catch(() => {
        return "";
      }),
    );
  });
  await signInAtPath({
    page: viewerPage,
    path,
    user: e2eWorkerDb.secondaryUser,
  });
  await expect(
    viewerPage.getByText("This page is not published yet"),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  expect((await Promise.all(responses)).join("\n")).not.toContain(secret);
}

/** Checks that only the author can read a shared page draft. */
export async function verifyDraftAuthorAccess(
  options: Readonly<AuthorAccessOptions>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, e2eViewerMembership } = options;
  const { admin, viewerUserId } = e2eViewerMembership;
  const resources: { id?: string } = {};
  let author: BrowserContext | undefined;
  let viewer: BrowserContext | undefined;
  try {
    const { id, secret } = await _seedSharedAuthorDraft({
      ...options,
      resources,
    });
    author = await browser.newContext({ baseURL });
    viewer = await browser.newContext({ baseURL });
    const path = `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`;
    await _checkDraftAccess({ author, viewer, path, secret, e2eWorkerDb });
  } finally {
    try {
      await author?.close();
    } finally {
      try {
        await viewer?.close();
      } finally {
        const { id } = resources;
        if (id) {
          try {
            await admin
              .from("resource_shares")
              .delete()
              .eq("resource_type", "data_page")
              .eq("resource_id", id)
              .eq("principal_id", viewerUserId);
          } finally {
            await deleteDataPagesByIds({ admin, dataPageIds: [id] });
          }
        }
      }
    }
  }
}

async function _expectDraftNotFound({
  context,
  path,
  user,
}: Readonly<{
  context: BrowserContext;
  path: string;
  user: E2EWorkerDb["secondaryUser"];
}>): Promise<void> {
  const page = await context.newPage();
  await signInAtPath({ page, path, user });
  await expect(page.getByText("Not Found", { exact: true })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
}

type CrossWorkspaceOptions = Pick<
  AuthorAccessOptions,
  "browser" | "baseURL" | "e2eWorkerDb"
>;

/** Checks that an unrelated workspace member cannot open a draft. */
export async function verifyCrossWorkspaceDraftAccess(
  options: Readonly<CrossWorkspaceOptions>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb } = options;
  const admin = createSupabaseAdminClient();
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: e2eWorkerDb.workspaceSlug,
  });
  const id = await seedDataPageWithDraft({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    document: makeEmptyDraftDocument(),
  });
  const otherSlug = `${e2eWorkerDb.workspaceSlug}-reader-other`;
  let context: BrowserContext | undefined;
  try {
    context = await browser.newContext({ baseURL });
    await provisionFreshE2EWorkspaceForOwner({
      ownerEmail: e2eWorkerDb.secondaryUser.email,
      workspaceSlug: otherSlug,
    });
    await _expectDraftNotFound({
      context,
      path: `/${otherSlug}/dashboards/preview/${id}`,
      user: e2eWorkerDb.secondaryUser,
    });
  } finally {
    try {
      await context?.close();
    } finally {
      try {
        await deleteDataPagesByIds({ admin, dataPageIds: [id] });
      } finally {
        await purgeE2EWorkspacesForOwner({
          supabaseAdminClient: admin,
          ownerEmail: e2eWorkerDb.secondaryUser.email,
          workspaceSlug: otherSlug,
        });
      }
    }
  }
}
