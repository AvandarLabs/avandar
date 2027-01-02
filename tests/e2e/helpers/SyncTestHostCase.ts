import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect } from "../fixtures/e2e.fixture";
import {
  getUserIdByEmail,
  teardownE2EWorkspaceBySlug,
} from "../setup/e2eTestWorkspaceLifecycle";
import { installDuckDbExtensionCache } from "../setup/installDuckDbExtensionCache";
import { stubFeaturebaseSdk } from "../setup/stubFeaturebaseSdk";
import { stubTurnstileScript } from "../setup/stubTurnstileScript";
import {
  deleteSeededCaseRecord,
  seedCaseRecord,
} from "./seedCaseRecord/seedCaseRecord";
import { getWorkspaceIdBySlug } from "./supabaseAdminClient";
import { getSupabaseUrlFromEnv } from "./supabaseEnv";
import { installOfflineSupabaseGate } from "./syncTestHost/installOfflineSupabaseGate/installOfflineSupabaseGate";
import { startSyncHost } from "./syncTestHost/startSyncHost";
import { LONG_WAIT, MEDIUM_WAIT } from "./timeouts";
import type { createSupabaseAdminClient } from "./supabaseAdminClient";
import type {
  OfflineSupabaseGate,
  TestHost,
} from "./syncTestHost/startSyncHost";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";

/** Tables routed through the loopback `SyncHost` on case E2E pages. */
export const SYNC_CASE_BOUND_TABLES = [
  "comments",
  "individuals",
  "activity_events",
] as const;

/** Options for opening an authenticated case page in an isolated context. */
export type OpenSyncCasePageOptions = {
  browser: Browser;
  baseURL: string | undefined;
  email: string;
  password: string;
  casePath: string;
  host?: TestHost;
  withGate?: boolean;
};

/** Options for seeding a workspace case type and single record for E2E. */
export type SeedSyncCaseContextOptions = {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  workspaceSlug: string;
  ownerEmail: string;
  caseTypeName: string;
  recordName: string;
};

/** Seeded case identifiers and route path returned by `seedSyncCaseContext`. */
export type SeedSyncCaseContextResult = {
  workspaceId: string;
  ownerId: string;
  conceptId: string;
  individualId: string;
  casePath: string;
};

/** Teardown handles passed to `cleanupSyncCaseTest` in `finally`. */
export type SyncCaseCleanupOptions = {
  contexts: ReadonlyArray<BrowserContext | undefined>;
  hosts: ReadonlyArray<TestHost | undefined>;
  admin: ReturnType<typeof createSupabaseAdminClient>;
  conceptId: string | undefined;
  secondaryWorkspace?: { ownerEmail: string; workspaceSlug: string };
};

async function _signInViaForm(options: {
  page: Page;
  email: string;
  password: string;
}): Promise<void> {
  await options.page.goto("/signin", { waitUntil: "domcontentloaded" });
  await options.page.getByLabel("Email").fill(options.email);
  await options.page
    .getByRole("textbox", { name: "Password" })
    .fill(options.password);
  await options.page.getByRole("button", { name: "Sign in" }).click();
  await expect(options.page).not.toHaveURL(/\/signin/, { timeout: LONG_WAIT });
}

async function _createIsolatedSyncCaseContext(options: {
  browser: Browser;
  baseURL: string | undefined;
}): Promise<BrowserContext> {
  const ctx = await options.browser.newContext({
    baseURL: options.baseURL,
    reducedMotion: "reduce",
  });
  await installDuckDbExtensionCache(ctx);
  await stubFeaturebaseSdk(ctx);
  await stubTurnstileScript(ctx);
  return ctx;
}

async function _seedSyncCaseContext(
  options: SeedSyncCaseContextOptions,
): Promise<SeedSyncCaseContextResult> {
  const { admin, workspaceSlug, ownerEmail } = options;
  const [workspaceId, ownerId] = await Promise.all([
    getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: workspaceSlug }),
    getUserIdByEmail({ supabaseAdminClient: admin, email: ownerEmail }),
  ]);
  const seeded = await seedCaseRecord({
    admin,
    workspaceId,
    ownerEmail,
    caseTypeName: options.caseTypeName,
    recordName: options.recordName,
  });
  const casePath = `/${workspaceSlug}/individual-manager/${seeded.conceptId}/${seeded.individualId}`;
  return { workspaceId, ownerId, ...seeded, casePath };
}

/**
 * Closes a context. Requests that the offline gate still forwards are let go
 * first, because they would fail the test once the context is gone.
 */
async function _closeSyncCaseContext(context: BrowserContext): Promise<void> {
  await context.unrouteAll({ behavior: "ignoreErrors" });
  await context.close();
}

async function _openSyncCasePage(options: OpenSyncCasePageOptions): Promise<{
  context: BrowserContext;
  page: Page;
  gate: OfflineSupabaseGate | undefined;
}> {
  const context = await _createIsolatedSyncCaseContext({
    browser: options.browser,
    baseURL: options.baseURL,
  });
  try {
    if (options.host) {
      await options.host.installInPage(context, {
        tables: [...SYNC_CASE_BOUND_TABLES],
      });
    }
    const supabaseOrigin = new URL(getSupabaseUrlFromEnv()).origin;
    const gate = options.withGate
      ? await installOfflineSupabaseGate({ context, supabaseOrigin })
      : undefined;
    const page = await context.newPage();
    await _signInViaForm({
      page,
      email: options.email,
      password: options.password,
    });
    await page.goto(options.casePath, { waitUntil: "domcontentloaded" });
    return { context, page, gate };
  } catch (error) {
    await _closeSyncCaseContext(context).catch(() => {});
    throw error;
  }
}

function _getCommentCardFromPage(options: {
  page: Page;
  text: string;
}): Locator {
  return options.page.getByRole("article").filter({ hasText: options.text });
}

async function _expectCaseCommentCardCount(options: {
  page: Page;
  text: string;
  count: number;
}): Promise<void> {
  await expect(_getCommentCardFromPage(options)).toHaveCount(options.count, {
    timeout: MEDIUM_WAIT,
  });
}

async function _postCaseComment(options: {
  page: Page;
  text: string;
}): Promise<void> {
  await options.page.getByLabel("Write an update", { exact: true }).click();
  await options.page.keyboard.type(options.text);
  await options.page.getByRole("button", { name: "Post", exact: true }).click();
}

async function _editCaseComment(options: {
  page: Page;
  from: string;
  to: string;
}): Promise<void> {
  const card = _getCommentCardFromPage({
    page: options.page,
    text: options.from,
  });
  const cardId = await card.getAttribute("id");
  const anchored = cardId ? options.page.locator(`#${cardId}`) : card;
  await anchored.hover();
  await anchored.getByRole("button", { name: "Comment actions" }).click();
  await options.page.getByRole("menuitem", { name: "Edit" }).click();
  await anchored.getByLabel("Edit comment", { exact: true }).click();
  await options.page.keyboard.press("ControlOrMeta+A");
  await options.page.keyboard.press("Backspace");
  await options.page.keyboard.type(options.to);
  await anchored.getByRole("button", { name: "Save", exact: true }).click();
}

async function _captureSyncCaseScreenshot(options: {
  page: Page;
  directory: string;
  filename: string;
}): Promise<void> {
  mkdirSync(options.directory, { recursive: true });
  await options.page.screenshot({
    path: join(options.directory, options.filename),
    mask: [options.page.locator("nav")],
    maskColor: "#1f2937",
  });
}

async function _cleanupSyncCaseTest(
  options: SyncCaseCleanupOptions,
): Promise<void> {
  await Promise.all(
    options.contexts.map((ctx) => {
      return ctx && _closeSyncCaseContext(ctx).catch(() => {});
    }),
  );
  await Promise.all(
    options.hosts.map((item) => {
      return item?.dispose().catch(() => {});
    }),
  );
  try {
    await deleteSeededCaseRecord({
      admin: options.admin,
      conceptId: options.conceptId,
    });
  } finally {
    if (options.secondaryWorkspace) {
      await teardownE2EWorkspaceBySlug(options.secondaryWorkspace);
    }
  }
}

type OpenCaseForCommentRefusalOptions = {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  browser: Browser;
  baseURL: string | undefined;
  workspaceSlug: string;
  email: string;
  password: string;
};

type OpenCaseForCommentRefusalResult = {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  host: TestHost;
  offline: Awaited<ReturnType<typeof _openSyncCasePage>>;
  individualId: string;
  cleanup: () => Promise<void>;
};

async function _openCaseForCommentRefusal(
  options: Readonly<OpenCaseForCommentRefusalOptions>,
): Promise<OpenCaseForCommentRefusalResult> {
  const { admin, browser, baseURL, workspaceSlug, email, password } = options;
  const setup = await _seedSyncCaseContext({
    admin,
    workspaceSlug,
    ownerEmail: email,
    caseTypeName: "E2E refused comment",
    recordName: "E2E refused comment case",
  });
  let host: TestHost | undefined;
  let context: BrowserContext | undefined;
  const cleanup = () => {
    return _cleanupSyncCaseTest({
      contexts: [context],
      hosts: [host],
      admin,
      conceptId: setup.conceptId,
    });
  };

  try {
    host = await startSyncHost({
      workspaceId: setup.workspaceId,
      personId: setup.ownerId,
      allowedOrigin: baseURL ? new URL(baseURL).origin : undefined,
      pollIntervalMs: 0,
    });
    await host.pull();
    const offline = await _openSyncCasePage({
      browser,
      baseURL,
      casePath: setup.casePath,
      host,
      withGate: true,
      email,
      password,
    });
    context = offline.context;
    return { admin, host, offline, individualId: setup.individualId, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

async function _expectOfflineCommentRefusal(
  options: Readonly<{
    admin: ReturnType<typeof createSupabaseAdminClient>;
    host: TestHost;
    offline: Awaited<ReturnType<typeof _openSyncCasePage>>;
    individualId: string;
  }>,
): Promise<void> {
  const { admin, host, offline, individualId } = options;
  const { page, gate } = offline;
  await expect(page.getByText("No activity on this case yet")).toBeVisible({
    timeout: MEDIUM_WAIT,
  });

  const text = "will be refused offline";
  await host.disconnect();
  gate!.block();
  await _postCaseComment({ page, text });
  await _expectCaseCommentCardCount({ page, text, count: 1 });

  const { error } = await admin
    .from("individuals")
    .delete()
    .eq("id", individualId);
  expect(error).toBeNull();
  await host.disconnectAfterApply();
  await expect(host.reconnect()).rejects.toMatchObject({
    code: "upstream_disconnected",
    status: 503,
  });
  await _expectCaseCommentCardCount({ page, text, count: 0 });
  expect((await host.status()).status.refusedCount).toBe(1);
}

/** Sets up isolated cases and drives comment actions in browser sync tests. */
export const SyncTestHostCase = {
  /** Creates a browser context with standard E2E caches and external stubs. */
  createIsolatedSyncCaseContext: _createIsolatedSyncCaseContext,

  /**
   * Seeds a case type and record and returns its workspace, owner, and path.
   */
  seedSyncCaseContext: _seedSyncCaseContext,

  /** Opens an isolated browser context, binds a sync host, and opens a case. */
  openSyncCasePage: _openSyncCasePage,

  /** Locates a comment article card matching `text` on a case page. */
  getCommentCardFromPage: _getCommentCardFromPage,

  /** Asserts that `count` comment cards matching `text` appear on the page. */
  expectCaseCommentCardCount: _expectCaseCommentCardCount,

  /** Types and posts a new comment through the case composer UI. */
  postCaseComment: _postCaseComment,

  /** Edits an existing comment card from `from` text to `to` text via UI. */
  editCaseComment: _editCaseComment,

  /** Saves a masked case-page screenshot under the branch temp directory. */
  captureSyncCaseScreenshot: _captureSyncCaseScreenshot,

  /** Closes contexts, disposes hosts, and removes seeded E2E fixtures. */
  cleanupSyncCaseTest: _cleanupSyncCaseTest,

  /**
   * Opens a case with polling disabled so the test can control send and pull.
   */
  openCaseForCommentRefusal: _openCaseForCommentRefusal,

  /**
   * Asserts a refused comment card disappears when the following pull fails.
   */
  expectOfflineCommentRefusal: _expectOfflineCommentRefusal,
};
