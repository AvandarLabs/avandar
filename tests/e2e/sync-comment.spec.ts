import { join } from "node:path";
import { expect, test } from "./fixtures/e2e.fixture";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { buildSyncTestHostBinary, startSyncHost } from "./helpers/syncTestHost";
import {
  captureSyncCaseScreenshot,
  cleanupSyncCaseTest,
  editCaseComment,
  expectCaseCommentCardCount,
  getCommentCardFromPage,
  openSyncCasePage,
  postCaseComment,
  seedSyncCaseContext,
} from "./helpers/syncTestHostCaseHelpers";
import {
  countServerCaseComments,
  makeDeniedCommentOperation,
  readCommentActivityAudit,
  readLocalCaseComments,
  readNormalCaseActivity,
  readProjectedCaseComments,
} from "./helpers/syncTestHostCaseOracles";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import {
  getUserIdByEmail,
  provisionFreshE2EWorkspaceForOwner,
} from "./setup/e2eTestWorkspaceLifecycle";
import type { TestHost } from "./helpers/syncTestHost";
import type { BrowserContext } from "@playwright/test";

const SCREENSHOT_DIR = join(
  process.cwd(),
  ".temp",
  "feat-desktop-s01-comment-sync",
);

test.beforeAll(() => {
  test.setTimeout(180_000);
  buildSyncTestHostBinary();
});

test("a local comment becomes one server card and shows a web edit", async ({
  browser,
  baseURL,
  e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { primaryUser, workspaceSlug } = e2eWorkerDb;
  let conceptId: string | undefined;
  let host: TestHost | undefined;
  let offlineContext: BrowserContext | undefined;
  let webContext: BrowserContext | undefined;
  try {
    const setup = await seedSyncCaseContext({
      admin,
      workspaceSlug,
      ownerEmail: primaryUser.email,
      caseTypeName: "E2E offline comment sync",
      recordName: "E2E Nadia Mensah",
    });
    conceptId = setup.conceptId;
    host = await startSyncHost({
      workspaceId: setup.workspaceId,
      personId: setup.ownerId,
      allowedOrigin: baseURL ? new URL(baseURL).origin : undefined,
      pollIntervalMs: 300,
    });
    await host.pull();
    const offline = await openSyncCasePage({
      browser,
      baseURL,
      casePath: setup.casePath,
      host,
      withGate: true,
      email: primaryUser.email,
      password: primaryUser.password,
    });
    offlineContext = offline.context;
    const gate = offline.gate!;
    await expect(
      offline.page.getByText("No activity on this case yet"),
    ).toBeVisible({ timeout: MEDIUM_WAIT });

    await host.disconnect();
    expect((await host.status()).connected).toBe(false);
    gate.block();
    await postCaseComment({ page: offline.page, text: "first" });
    await expectCaseCommentCardCount({
      page: offline.page,
      text: "first",
      count: 1,
    });
    await editCaseComment({
      page: offline.page,
      from: "first",
      to: "local edit",
    });
    await expectCaseCommentCardCount({
      page: offline.page,
      text: "local edit",
      count: 1,
    });
    await expectCaseCommentCardCount({
      page: offline.page,
      text: "first",
      count: 0,
    });
    expect((await host.status()).connected).toBe(false);
    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);
    const localRows = await readLocalCaseComments({
      host,
      individualId: setup.individualId,
    });
    expect(localRows).toHaveLength(1);
    const localCommentId = String(localRows[0]?.id ?? "");
    expect(localRows[0]?.body_text).toBe("local edit");
    expect(
      await countServerCaseComments({
        admin,
        individualId: setup.individualId,
      }),
    ).toBe(0);

    await host.kill();
    await host.restart();
    expect((await host.status()).connected).toBe(false);
    await offline.page.reload({ waitUntil: "domcontentloaded" });
    await expectCaseCommentCardCount({
      page: offline.page,
      text: "local edit",
      count: 1,
    });
    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);

    await host.reconnect();
    expect(await host.status()).toMatchObject({
      connected: true,
      status: { waitingCount: 0, sendingCount: 0, acceptedCount: 0 },
    });
    await expect(
      getCommentCardFromPage({
        page: offline.page,
        text: "local edit",
      }).getByText("edited", { exact: true }),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
    await expectCaseCommentCardCount({
      page: offline.page,
      text: "local edit",
      count: 1,
    });

    const web = await openSyncCasePage({
      browser,
      baseURL,
      casePath: setup.casePath,
      email: primaryUser.email,
      password: primaryUser.password,
    });
    webContext = web.context;
    await expectCaseCommentCardCount({
      page: web.page,
      text: "local edit",
      count: 1,
    });

    const audit = await readCommentActivityAudit({
      admin,
      individualId: setup.individualId,
      commentId: localCommentId,
    });
    expect(audit.created).toHaveLength(1);
    expect(audit.created[0]).toMatchObject({
      source: "avandar",
      actor_user_id: setup.ownerId,
      payload: {},
    });
    expect(audit.editedCount).toBe(1);
    expect(audit.revision).toMatchObject({
      reason: "edit",
      body_text: "first",
    });

    await editCaseComment({
      page: web.page,
      from: "local edit",
      to: "web edit",
    });
    await expectCaseCommentCardCount({
      page: web.page,
      text: "web edit",
      count: 1,
    });
    await expectCaseCommentCardCount({
      page: offline.page,
      text: "web edit",
      count: 1,
    });
    await expectCaseCommentCardCount({
      page: offline.page,
      text: "local edit",
      count: 0,
    });
    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);

    await captureSyncCaseScreenshot({
      page: offline.page,
      directory: SCREENSHOT_DIR,
      filename: "offline-comment-synced.png",
    });
  } finally {
    await cleanupSyncCaseTest({
      contexts: [webContext, offlineContext],
      hosts: [host],
      admin,
      conceptId,
    });
  }
});

test("a caller without workspace access sees only what a normal read allows", async ({
  browser,
  baseURL,
  e2eWorkerDb,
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
      ownerEmail: secondaryUser.email,
      workspaceSlug: secondarySlug,
    });
    const [setup, secondaryId] = await Promise.all([
      seedSyncCaseContext({
        admin,
        workspaceSlug,
        ownerEmail: primaryUser.email,
        caseTypeName: "E2E access parity",
        recordName: "E2E Samuel Boateng",
      }),
      getUserIdByEmail({
        supabaseAdminClient: admin,
        email: secondaryUser.email,
      }),
    ]);
    conceptId = setup.conceptId;
    const origin = baseURL ? new URL(baseURL).origin : undefined;
    primaryHost = await startSyncHost({
      workspaceId: setup.workspaceId,
      personId: setup.ownerId,
      allowedOrigin: origin,
      pollIntervalMs: 0,
    });
    secondaryHost = await startSyncHost({
      workspaceId: setup.workspaceId,
      personId: secondaryId,
      allowedOrigin: origin,
      pollIntervalMs: 0,
    });
    await primaryHost.pull();

    const primary = await openSyncCasePage({
      browser,
      baseURL,
      casePath: setup.casePath,
      host: primaryHost,
      email: primaryUser.email,
      password: primaryUser.password,
    });
    primaryContext = primary.context;
    await expect(
      primary.page.getByText("No activity on this case yet"),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
    await postCaseComment({
      page: primary.page,
      text: "workspace member note",
    });
    await expectCaseCommentCardCount({
      page: primary.page,
      text: "workspace member note",
      count: 1,
    });
    await primaryHost.sync();
    await secondaryHost.pull();

    const [primaryRead, secondaryRead] = await Promise.all([
      readNormalCaseActivity({
        email: primaryUser.email,
        password: primaryUser.password,
        individualId: setup.individualId,
      }),
      readNormalCaseActivity({
        email: secondaryUser.email,
        password: secondaryUser.password,
        individualId: setup.individualId,
      }),
    ]);
    expect(primaryRead).toEqual({ events: 1, comments: 1, individuals: 1 });
    expect(secondaryRead).toEqual({ events: 0, comments: 0, individuals: 0 });

    const [primaryData, secondaryData] = await Promise.all([
      readProjectedCaseComments({
        host: primaryHost,
        individualId: setup.individualId,
      }),
      readProjectedCaseComments({
        host: secondaryHost,
        individualId: setup.individualId,
      }),
    ]);
    expect(primaryData.entries).toHaveLength(1);
    const entry = primaryData.entries[0]!;
    expect(entry.comment?.body_text).toBe("workspace member note");
    expect(
      await readProjectedCaseComments({
        host: primaryHost,
        individualId: setup.individualId,
        before: {
          occurredAt: entry.occurred_at,
          recordedAt: entry.recorded_at,
          id: entry.id,
        },
      }),
    ).toEqual({ entries: [], hasMore: false });
    expect(secondaryData).toEqual({ entries: [], hasMore: false });
    expect(await secondaryHost.read({ table: "individuals" })).toEqual([]);
    expect(await secondaryHost.read({ table: "comments" })).toEqual([]);
    expect(await secondaryHost.read({ table: "activity_events" })).toEqual([]);

    await secondaryHost.request(
      makeDeniedCommentOperation({
        workspaceId: setup.workspaceId,
        individualId: setup.individualId,
      }),
    );
    expect((await secondaryHost.sync()).status.refusedCount).toBe(1);
    expect(await secondaryHost.read({ table: "comments" })).toEqual([]);

    const secondary = await openSyncCasePage({
      browser,
      baseURL,
      email: secondaryUser.email,
      password: secondaryUser.password,
      casePath: setup.casePath,
      host: secondaryHost,
    });
    secondaryContext = secondary.context;
    await expect(secondary.page).toHaveURL(/\/invalid-workspace/, {
      timeout: MEDIUM_WAIT,
    });
    await expect(secondary.page.getByText("workspace member note")).toHaveCount(
      0,
    );
  } finally {
    await cleanupSyncCaseTest({
      contexts: [secondaryContext, primaryContext],
      hosts: [secondaryHost, primaryHost],
      admin,
      conceptId,
      secondaryWorkspace: {
        ownerEmail: secondaryUser.email,
        workspaceSlug: secondarySlug,
      },
    });
  }
});

async function _expectOfflineCommentRefusal(options: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  host: TestHost;
  offline: Awaited<ReturnType<typeof openSyncCasePage>>;
  individualId: string;
}): Promise<void> {
  const { admin, host, offline, individualId } = options;
  const { page, gate } = offline;
  await expect(page.getByText("No activity on this case yet")).toBeVisible({
    timeout: MEDIUM_WAIT,
  });

  const text = "will be refused offline";
  await host.disconnect();
  gate!.block();
  await postCaseComment({ page, text });
  await expectCaseCommentCardCount({ page, text, count: 1 });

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
  await expectCaseCommentCardCount({ page, text, count: 0 });
  expect((await host.status()).status.refusedCount).toBe(1);
}

test("an open case page drops a refused comment card even when the following pull fails", async ({
  browser,
  baseURL,
  e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { primaryUser, workspaceSlug } = e2eWorkerDb;
  const setup = await seedSyncCaseContext({
    admin,
    workspaceSlug,
    ownerEmail: primaryUser.email,
    caseTypeName: "E2E refused comment",
    recordName: "E2E refused comment case",
  });
  let host: TestHost | undefined;
  let context: BrowserContext | undefined;
  try {
    host = await startSyncHost({
      workspaceId: setup.workspaceId,
      personId: setup.ownerId,
      allowedOrigin: baseURL ? new URL(baseURL).origin : undefined,
      pollIntervalMs: 0,
    });
    await host.pull();
    const offline = await openSyncCasePage({
      browser,
      baseURL,
      casePath: setup.casePath,
      host,
      withGate: true,
      ...primaryUser,
    });
    context = offline.context;
    const { individualId } = setup;
    await _expectOfflineCommentRefusal({ admin, host, offline, individualId });
  } finally {
    await cleanupSyncCaseTest({
      contexts: [context],
      hosts: [host],
      admin,
      conceptId: setup.conceptId,
    });
  }
});
