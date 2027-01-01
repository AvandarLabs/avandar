import { join } from "node:path";
import { expect, test } from "./fixtures/e2e.fixture";
import { expectCommentAdapterRestartOutcomes } from "./helpers/expectCommentAdapterRestartOutcomes";
import { expectRestoredDraftPostsOnce } from "./helpers/expectRestoredDraftPostsOnce";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { startSyncHost } from "./helpers/syncTestHost/startSyncHost";
import { SyncTestHostBuild } from "./helpers/syncTestHost/SyncTestHostBuild/SyncTestHostBuild";
import { SyncTestHostCase } from "./helpers/SyncTestHostCase";
import { SyncTestHostCaseOracles } from "./helpers/SyncTestHostCaseOracles";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import {
  getUserIdByEmail,
  provisionFreshE2EWorkspaceForOwner,
} from "./setup/e2eTestWorkspaceLifecycle";
import type { TestHost } from "./helpers/syncTestHost/startSyncHost";
import type { BrowserContext } from "@playwright/test";

const SCREENSHOT_DIR = join(
  process.cwd(),
  ".temp",
  "feat-desktop-s01-comment-sync",
);

test.beforeAll(() => {
  test.setTimeout(180_000);
  SyncTestHostBuild.buildSyncTestHostBinary();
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
    const setup = await SyncTestHostCase.seedSyncCaseContext({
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
    const offline = await SyncTestHostCase.openSyncCasePage({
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
    await SyncTestHostCase.postCaseComment({
      page: offline.page,
      text: "first",
    });
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: offline.page,
      text: "first",
      count: 1,
    });
    await SyncTestHostCase.editCaseComment({
      page: offline.page,
      from: "first",
      to: "local edit",
    });
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: offline.page,
      text: "local edit",
      count: 1,
    });
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: offline.page,
      text: "first",
      count: 0,
    });
    expect((await host.status()).connected).toBe(false);
    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);
    const localRows = await SyncTestHostCaseOracles.readLocalCaseComments({
      host,
      individualId: setup.individualId,
    });
    expect(localRows).toHaveLength(1);
    const localCommentId = String(localRows[0]?.id ?? "");
    expect(localRows[0]?.body_text).toBe("local edit");
    expect(
      await SyncTestHostCaseOracles.countServerCaseComments({
        admin,
        individualId: setup.individualId,
      }),
    ).toBe(0);
    await host.kill();
    await host.restart();
    expect((await host.status()).connected).toBe(false);
    await offline.page.reload({ waitUntil: "domcontentloaded" });
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: offline.page,
      text: "local edit",
      count: 1,
    });
    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);

    await host.reconnect();
    expect(await host.status()).toMatchObject({
      connected: true,
      status: {
        waitingCount: 0,
        sendingCount: 0,
        acceptedCount: 0,
        refusedCount: 0,
        blockedCount: 0,
      },
    });
    await expect(
      SyncTestHostCase.getCommentCardFromPage({
        page: offline.page,
        text: "local edit",
      }).getByText("edited", { exact: true }),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: offline.page,
      text: "local edit",
      count: 1,
    });

    const web = await SyncTestHostCase.openSyncCasePage({
      browser,
      baseURL,
      casePath: setup.casePath,
      email: primaryUser.email,
      password: primaryUser.password,
    });
    webContext = web.context;
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: web.page,
      text: "local edit",
      count: 1,
    });

    await SyncTestHostCaseOracles.expectCommentEditAudit({
      admin,
      setup,
      commentId: localCommentId,
    });

    await SyncTestHostCase.editCaseComment({
      page: web.page,
      from: "local edit",
      to: "web edit",
    });
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: web.page,
      text: "web edit",
      count: 1,
    });
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: offline.page,
      text: "web edit",
      count: 1,
    });
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: offline.page,
      text: "local edit",
      count: 0,
    });
    expect(gate.escapedComments).toEqual([]);
    expect(gate.escapedActivity).toEqual([]);

    await SyncTestHostCase.captureSyncCaseScreenshot({
      page: offline.page,
      directory: SCREENSHOT_DIR,
      filename: "offline-comment-synced.png",
    });
  } finally {
    await SyncTestHostCase.cleanupSyncCaseTest({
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
    const secondaryId = await getUserIdByEmail({
      supabaseAdminClient: admin,
      email: secondaryUser.email,
    });
    const setup = await SyncTestHostCase.seedSyncCaseContext({
      admin,
      workspaceSlug,
      ownerEmail: primaryUser.email,
      caseTypeName: "E2E access parity",
      recordName: "E2E Samuel Boateng",
    });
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

    const primary = await SyncTestHostCase.openSyncCasePage({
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
    await SyncTestHostCase.postCaseComment({
      page: primary.page,
      text: "workspace member note",
    });
    await SyncTestHostCase.expectCaseCommentCardCount({
      page: primary.page,
      text: "workspace member note",
      count: 1,
    });
    await primaryHost.sync();
    await secondaryHost.pull();

    const [primaryRead, secondaryRead] = await Promise.all([
      SyncTestHostCaseOracles.readNormalCaseActivity({
        email: primaryUser.email,
        password: primaryUser.password,
        individualId: setup.individualId,
      }),
      SyncTestHostCaseOracles.readNormalCaseActivity({
        email: secondaryUser.email,
        password: secondaryUser.password,
        individualId: setup.individualId,
      }),
    ]);
    expect(primaryRead).toEqual({ events: 1, comments: 1, individuals: 1 });
    expect(secondaryRead).toEqual({ events: 0, comments: 0, individuals: 0 });

    const [primaryData, secondaryData] = await Promise.all([
      SyncTestHostCaseOracles.readProjectedCaseComments({
        host: primaryHost,
        individualId: setup.individualId,
      }),
      SyncTestHostCaseOracles.readProjectedCaseComments({
        host: secondaryHost,
        individualId: setup.individualId,
      }),
    ]);
    expect(primaryData.entries).toHaveLength(1);
    const entry = primaryData.entries[0]!;
    expect(entry.comment?.body_text).toBe("workspace member note");
    expect(
      await SyncTestHostCaseOracles.readProjectedCaseComments({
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
      SyncTestHostCaseOracles.makeDeniedCommentOperation({
        workspaceId: setup.workspaceId,
        individualId: setup.individualId,
      }),
    );
    expect((await secondaryHost.sync()).status.refusedCount).toBe(1);
    expect(await secondaryHost.read({ table: "comments" })).toEqual([]);

    const secondary = await SyncTestHostCase.openSyncCasePage({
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
    const deniedComment = secondary.page.getByText("workspace member note");
    await expect(deniedComment).toHaveCount(0);
  } finally {
    await SyncTestHostCase.cleanupSyncCaseTest({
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

test("an open case page drops a refused comment card even when the following pull fails", async ({
  browser,
  baseURL,
  e2eWorkerDb,
}) => {
  const { cleanup, ...scenario } =
    await SyncTestHostCase.openCaseForCommentRefusal({
      admin: createSupabaseAdminClient(),
      browser,
      baseURL,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
      ...e2eWorkerDb.primaryUser,
    });
  try {
    await SyncTestHostCase.expectOfflineCommentRefusal(scenario);
  } finally {
    await cleanup();
  }
});

test("comment adapter distinguishes failed local commit from unconfirmed send through restart", async ({
  browser,
  baseURL,
  e2eWorkerDb,
}) => {
  await expectCommentAdapterRestartOutcomes({
    admin: createSupabaseAdminClient(),
    browser,
    baseURL,
    workspaceSlug: e2eWorkerDb.workspaceSlug,
    ...e2eWorkerDb.primaryUser,
  });
});

(
  [
    {
      title: "in the web app",
      firstPostLocation: "server",
    },
    {
      title: "on a computer that has not sent it yet",
      firstPostLocation: "computer",
    },
    {
      title: "on a computer that already sent it",
      firstPostLocation: "computer_and_server",
    },
    {
      title: "on a computer that still has it after the server refused it",
      firstPostLocation: "refused",
    },
  ] as const
).forEach(({ title, firstPostLocation }) => {
  test(`an update whose answer is lost is posted once after a reload ${title}`, async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await expectRestoredDraftPostsOnce({
      admin: createSupabaseAdminClient(),
      browser,
      baseURL,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
      firstPostLocation,
      otherUserEmail: e2eWorkerDb.secondaryUser.email,
      ...e2eWorkerDb.primaryUser,
    });
  });
});
