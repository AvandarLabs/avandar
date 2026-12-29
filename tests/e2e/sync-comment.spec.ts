/* oxlint-disable max-lines -- Two multi-context sync E2E flows */
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { createCaseProjection } from "../../packages/shared/sync/test-host/caseProjection";
import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { deleteSeededCaseRecord, seedCaseRecord } from "./helpers/seedCaseRecord";
import { createSupabaseAdminClient, getWorkspaceIdBySlug } from "./helpers/supabaseAdminClient";
import { getSupabaseAnonKeyFromEnv, getSupabaseUrlFromEnv } from "./helpers/supabaseEnv";
import { installOfflineSupabaseGate, startSyncHost } from "./helpers/syncTestHost";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { getUserIdByEmail, provisionFreshE2EWorkspaceForOwner, teardownE2EWorkspaceBySlug } from "./setup/e2eTestWorkspaceLifecycle";
import { installDuckDbExtensionCache } from "./setup/installDuckDbExtensionCache";
import { stubFeaturebaseSdk } from "./setup/stubFeaturebaseSdk";
import { stubTurnstileScript } from "./setup/stubTurnstileScript";
import type { OfflineSupabaseGate, TestHost } from "./helpers/syncTestHost";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";

const SCREENSHOT_DIR = join(process.cwd(), ".temp", "feat-desktop-s01-comment-sync");
const BOUND_TABLES = ["comments", "individuals", "activity_events"] as const;

type OpenCasePageOptions = {
  browser: Browser;
  baseURL: string | undefined;
  email: string;
  password: string;
  workspaceSlug: string;
  casePath: string;
  host?: TestHost;
  withGate?: boolean;
};

type SeedCaseSetupOptions = {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  workspaceSlug: string;
  ownerEmail: string;
  caseTypeName: string;
  recordName: string;
};

type CleanupOptions = {
  contexts: ReadonlyArray<BrowserContext | undefined>;
  hosts: ReadonlyArray<TestHost | undefined>;
  admin: ReturnType<typeof createSupabaseAdminClient>;
  conceptId: string | undefined;
  secondaryWorkspace?: { ownerEmail: string; workspaceSlug: string };
};

async function _createIsolatedContext(options: {
  browser: Browser;
  baseURL: string | undefined;
}): Promise<BrowserContext> {
  const ctx = await options.browser.newContext({
    baseURL: options.baseURL, reducedMotion: "reduce",
  });
  await installDuckDbExtensionCache(ctx);
  await stubFeaturebaseSdk(ctx);
  await stubTurnstileScript(ctx);
  return ctx;
}

async function _seedCaseContext(options: SeedCaseSetupOptions): Promise<{
  workspaceId: string;
  ownerId: string;
  conceptId: string;
  individualId: string;
  casePath: string;
}> {
  const { admin, workspaceSlug, ownerEmail } = options;
  const [workspaceId, ownerId] = await Promise.all([
    getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: workspaceSlug }),
    getUserIdByEmail({ supabaseAdminClient: admin, email: ownerEmail }),
  ]);
  const seeded = await seedCaseRecord({
    admin, workspaceId, ownerEmail,
    caseTypeName: options.caseTypeName, recordName: options.recordName,
  });
  const casePath = `/${workspaceSlug}/individual-manager/${seeded.conceptId}/${seeded.individualId}`;
  return { workspaceId, ownerId, ...seeded, casePath };
}

async function _openCasePage(options: OpenCasePageOptions): Promise<{
  context: BrowserContext;
  page: Page;
  gate: OfflineSupabaseGate | undefined;
}> {
  const context = await _createIsolatedContext({
    browser: options.browser, baseURL: options.baseURL,
  });
  try {
    if (options.host) {
      await options.host.installInPage(context, { tables: [...BOUND_TABLES] });
    }
    const supabaseOrigin = new URL(getSupabaseUrlFromEnv()).origin;
    const gate = options.withGate
      ? await installOfflineSupabaseGate({ context, supabaseOrigin })
      : undefined;
    const page = await context.newPage();
    await signInWithEmailPassword(page, {
      email: options.email, password: options.password,
      workspaceSlug: options.workspaceSlug,
    });
    await page.goto(options.casePath);
    return { context, page, gate };
  } catch (error) {
    await context.close().catch(() => {});
    throw error;
  }
}

function _card(options: { page: Page; text: string }): Locator {
  return options.page.getByRole("article").filter({ hasText: options.text });
}

async function _expectCard(options: {
  page: Page;
  text: string;
  count: number;
}): Promise<void> {
  await expect(_card(options)).toHaveCount(options.count, {
    timeout: MEDIUM_WAIT,
  });
}

async function _post(options: { page: Page; text: string }): Promise<void> {
  await options.page.getByLabel("Write an update", { exact: true }).click();
  await options.page.keyboard.type(options.text);
  await options.page.getByRole("button", { name: "Post", exact: true }).click();
}

async function _edit(options: {
  page: Page;
  from: string;
  to: string;
}): Promise<void> {
  const card = _card({ page: options.page, text: options.from });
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

async function _readNormalCaseActivity(options: {
  email: string;
  password: string;
  individualId: string;
}): Promise<{ comments: number; events: number; individuals: number }> {
  const client = createClient(
    getSupabaseUrlFromEnv(),
    getSupabaseAnonKeyFromEnv(),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { error } = await client.auth.signInWithPassword({
    email: options.email, password: options.password,
  });
  if (error) {
    throw new Error(`Sign-in failed for ${options.email}: ${error.message}`);
  }
  const [ev, cm, ind] = await Promise.all([
    client.rpc("rpc_activity_events__get_case_page", {
      p_individual_id: options.individualId,
      p_kinds: ["comment_created"],
      p_limit: 50,
    }),
    client.from("comments").select("id").eq("individual_id", options.individualId),
    client.from("individuals").select("id").eq("id", options.individualId),
  ]);
  if (ev.error || cm.error || ind.error) {
    throw new Error("Normal user read failed unexpectedly.");
  }
  return {
    events: (ev.data ?? []).length,
    comments: (cm.data ?? []).length,
    individuals: (ind.data ?? []).length,
  };
}

async function _cleanup(options: CleanupOptions): Promise<void> {
  await Promise.all(
    options.contexts.map((ctx) => {
      return ctx?.close().catch(() => {});
    }),
  );
  await Promise.all(
    options.hosts.map((item) => {
      return item?.dispose().catch(() => {});
    }),
  );
  try {
    await deleteSeededCaseRecord({
      admin: options.admin, conceptId: options.conceptId,
    });
  } finally {
    if (options.secondaryWorkspace) {
      await teardownE2EWorkspaceBySlug(options.secondaryWorkspace);
    }
  }
}

test("a local comment becomes one server card and shows a web edit", async ({
  browser, baseURL, e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { primaryUser, workspaceSlug } = e2eWorkerDb;
  let conceptId: string | undefined;
  let host: TestHost | undefined;
  let offlineContext: BrowserContext | undefined;
  let webContext: BrowserContext | undefined;
  try {
    const setup = await _seedCaseContext({
      admin, workspaceSlug, ownerEmail: primaryUser.email,
      caseTypeName: "E2E offline comment sync", recordName: "E2E Nadia Mensah",
    });
    conceptId = setup.conceptId;
    host = await startSyncHost({
      workspaceId: setup.workspaceId, personId: setup.ownerId,
      allowedOrigin: baseURL ? new URL(baseURL).origin : undefined,
      pollIntervalMs: 300,
    });
    await host.pull();
    const offline = await _openCasePage({
      browser, baseURL, workspaceSlug, casePath: setup.casePath, host,
      withGate: true, email: primaryUser.email, password: primaryUser.password,
    });
    offlineContext = offline.context;
    const gate = offline.gate!;
    await expect(
      offline.page.getByText("No activity on this case yet"),
    ).toBeVisible({ timeout: MEDIUM_WAIT });

    await host.disconnect();
    expect((await host.status()).connected).toBe(false);
    gate.block();
    await _post({ page: offline.page, text: "first" });
    await _expectCard({ page: offline.page, text: "first", count: 1 });
    await _edit({ page: offline.page, from: "first", to: "local edit" });
    await _expectCard({ page: offline.page, text: "local edit", count: 1 });
    await _expectCard({ page: offline.page, text: "first", count: 0 });
    expect((await host.status()).connected).toBe(false);
    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);
    const localRows = await host.read({
      table: "comments",
      filters: [{ column: "individual_id", op: { type: "eq", value: setup.individualId } }],
    });
    expect(localRows).toHaveLength(1);
    const localCommentId = String(localRows[0]?.id ?? "");
    expect(localRows[0]?.body_text).toBe("local edit");
    const { count: offlineCount } = await admin
      .from("comments")
      .select("id", { count: "exact", head: true })
      .eq("individual_id", setup.individualId)
      .throwOnError();
    expect(offlineCount).toBe(0);

    await host.kill();
    await host.restart();
    expect((await host.status()).connected).toBe(false);
    await offline.page.reload({ waitUntil: "domcontentloaded" });
    await _expectCard({ page: offline.page, text: "local edit", count: 1 });
    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);

    await host.reconnect();
    expect(await host.status()).toMatchObject({
      connected: true,
      status: { waitingCount: 0, sendingCount: 0, acceptedCount: 0 },
    });
    await expect(
      _card({ page: offline.page, text: "local edit" }).getByText("edited", { exact: true }),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
    await _expectCard({ page: offline.page, text: "local edit", count: 1 });

    const web = await _openCasePage({
      browser, baseURL, workspaceSlug, casePath: setup.casePath,
      email: primaryUser.email, password: primaryUser.password,
    });
    webContext = web.context;
    await _expectCard({ page: web.page, text: "local edit", count: 1 });

    const { data: events } = await admin
      .from("activity_events")
      .select("id, kind, source, actor_user_id, comment_id, payload")
      .eq("individual_id", setup.individualId)
      .eq("comment_id", localCommentId)
      .throwOnError();
    const created = events.filter((ev) => {
      return ev.kind === "comment_created";
    });
    const edited = events.filter((ev) => {
      return ev.kind === "comment_edited";
    });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      source: "avandar", actor_user_id: setup.ownerId, payload: {},
    });
    expect(edited).toHaveLength(1);
    const revId = String(
      (edited[0]?.payload as Record<string, unknown> | null)?.revision_id ?? "",
    );
    const { data: rev } = await admin
      .from("comment_revisions").select("id, reason, body_text")
      .eq("id", revId).single().throwOnError();
    expect(rev).toMatchObject({ reason: "edit", body_text: "first" });

    await _edit({ page: web.page, from: "local edit", to: "web edit" });
    await _expectCard({ page: web.page, text: "web edit", count: 1 });
    await _expectCard({ page: offline.page, text: "web edit", count: 1 });
    await _expectCard({ page: offline.page, text: "local edit", count: 0 });
    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);

    mkdirSync(SCREENSHOT_DIR, { recursive: true });
    await offline.page.screenshot({
      path: join(SCREENSHOT_DIR, "offline-comment-synced.png"),
      mask: [offline.page.locator("nav")],
      maskColor: "#1f2937",
    });
  } finally {
    await _cleanup({
      contexts: [webContext, offlineContext], hosts: [host], admin, conceptId,
    });
  }
});

test("a caller without workspace access sees only what a normal read allows", async ({
  browser, baseURL, e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { primaryUser, secondaryUser, workspaceSlug } = e2eWorkerDb;
  const secondarySlug = `${workspaceSlug}-secondary`;
  let conceptId: string | undefined;
  let primaryHost: TestHost | undefined;
  let secondaryHost: TestHost | undefined;
  let primaryContext: BrowserContext | undefined;
  let secondaryContext: BrowserContext | undefined;
  try {
    await provisionFreshE2EWorkspaceForOwner({
      ownerEmail: secondaryUser.email, workspaceSlug: secondarySlug,
    });
    const [setup, secondaryId] = await Promise.all([
      _seedCaseContext({
        admin, workspaceSlug, ownerEmail: primaryUser.email,
        caseTypeName: "E2E access parity", recordName: "E2E Samuel Boateng",
      }),
      getUserIdByEmail({
        supabaseAdminClient: admin, email: secondaryUser.email,
      }),
    ]);
    conceptId = setup.conceptId;
    const origin = baseURL ? new URL(baseURL).origin : undefined;
    primaryHost = await startSyncHost({
      workspaceId: setup.workspaceId, personId: setup.ownerId,
      allowedOrigin: origin, pollIntervalMs: 0,
    });
    secondaryHost = await startSyncHost({
      workspaceId: setup.workspaceId, personId: secondaryId,
      allowedOrigin: origin, pollIntervalMs: 0,
    });
    await primaryHost.pull();

    const primary = await _openCasePage({
      browser, baseURL, workspaceSlug, casePath: setup.casePath,
      host: primaryHost, email: primaryUser.email,
      password: primaryUser.password,
    });
    primaryContext = primary.context;
    await expect(
      primary.page.getByText("No activity on this case yet"),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
    await _post({ page: primary.page, text: "workspace member note" });
    await _expectCard({ page: primary.page, text: "workspace member note", count: 1 });
    await primaryHost.sync();
    await secondaryHost.pull();

    const [primaryRead, secondaryRead] = await Promise.all([
      _readNormalCaseActivity({
        email: primaryUser.email, password: primaryUser.password,
        individualId: setup.individualId,
      }),
      _readNormalCaseActivity({
        email: secondaryUser.email, password: secondaryUser.password,
        individualId: setup.individualId,
      }),
    ]);
    expect(primaryRead).toEqual({ events: 1, comments: 1, individuals: 1 });
    expect(secondaryRead).toEqual({ events: 0, comments: 0, individuals: 0 });

    const idMap = <T,>(row: T): T => {
      return row;
    };
    const primaryProj = createCaseProjection({
      host: primaryHost.asSyncHost(), mapRow: idMap,
    });
    const secondaryProj = createCaseProjection({
      host: secondaryHost.asSyncHost(), mapRow: idMap,
    });
    const input = {
      individualId: setup.individualId, kinds: ["comment_created"] as const,
      limit: 50, before: undefined,
    };
    const [primaryData, secondaryData] = await Promise.all([
      primaryProj(input), secondaryProj(input),
    ]);
    expect(primaryData.entries).toHaveLength(1);
    const entry = primaryData.entries[0]!;
    expect(entry.comment?.body_text).toBe("workspace member note");
    const cursor = {
      occurredAt: entry.occurred_at,
      recordedAt: entry.recorded_at,
      id: entry.id,
    };
    expect(await primaryProj({ ...input, before: cursor })).toEqual({
      entries: [], hasMore: false,
    });
    expect(secondaryData).toEqual({ entries: [], hasMore: false });
    expect(await secondaryHost.read({ table: "individuals" })).toEqual([]);
    expect(await secondaryHost.read({ table: "comments" })).toEqual([]);
    expect(await secondaryHost.read({ table: "activity_events" })).toEqual([]);

    const deniedId = randomUUID();
    const deniedBody = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "no" }] }],
    };
    await secondaryHost.request({
      operationId: randomUUID(), workspaceId: setup.workspaceId,
      changes: [{
        table: "comments", key: deniedId, kind: "insert",
        data: {
          id: deniedId, workspace_id: setup.workspaceId,
          individual_id: setup.individualId, body: deniedBody,
          body_text: "no", body_schema_version: 1,
        },
      }],
    });
    expect((await secondaryHost.sync()).status.refusedCount).toBe(1);
    expect(await secondaryHost.read({ table: "comments" })).toEqual([]);

    secondaryContext = await _createIsolatedContext({ browser, baseURL });
    await secondaryHost.installInPage(secondaryContext, {
      tables: [...BOUND_TABLES],
    });
    const secondaryPage = await secondaryContext.newPage();
    await secondaryPage.goto("/signin", { waitUntil: "domcontentloaded" });
    await secondaryPage.getByLabel("Email").fill(secondaryUser.email);
    await secondaryPage
      .getByRole("textbox", { name: "Password" }).fill(secondaryUser.password);
    await secondaryPage.getByRole("button", { name: "Sign in" }).click();
    await expect(secondaryPage).not.toHaveURL(/\/signin/, { timeout: LONG_WAIT });
    await secondaryPage.goto(setup.casePath);
    await expect(secondaryPage).toHaveURL(/\/invalid-workspace/, { timeout: MEDIUM_WAIT });
    await expect(secondaryPage.getByText("workspace member note")).toHaveCount(0);
  } finally {
    await _cleanup({
      contexts: [secondaryContext, primaryContext],
      hosts: [secondaryHost, primaryHost],
      admin, conceptId,
      secondaryWorkspace: {
        ownerEmail: secondaryUser.email, workspaceSlug: secondarySlug,
      },
    });
  }
});
