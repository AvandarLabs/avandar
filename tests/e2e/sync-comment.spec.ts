import { join } from "node:path";
import { expect, test } from "./fixtures/e2e.fixture";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { buildSyncTestHostBinary, startSyncHost } from "./helpers/syncTestHost";
import { expectCommentAdapterRestartOutcomes } from "./helpers/syncTestHostCaseAdapterOracles";
import {
  captureSyncCaseScreenshot,
  cleanupSyncCaseTest,
  editCaseComment,
  expectCaseCommentCardCount,
  expectOfflineCommentRefusal,
  getCommentCardFromPage,
  openCaseForCommentRefusal,
  openSyncCasePage,
  postCaseComment,
  seedSyncCaseContext,
} from "./helpers/syncTestHostCaseHelpers";
import {
  countServerCaseComments,
  expectCommentEditAudit,
  makeDeniedCommentOperation,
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
      status: {
        waitingCount: 0,
        sendingCount: 0,
        acceptedCount: 0,
        refusedCount: 0,
        blockedCount: 0,
      },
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

    await expectCommentEditAudit({ admin, setup, commentId: localCommentId });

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
    const deniedComment = secondary.page.getByText("workspace member note");
    await expect(deniedComment).toHaveCount(0);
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

test("an open case page drops a refused comment card even when the following pull fails", async ({
  browser,
  baseURL,
  e2eWorkerDb,
}) => {
  const { cleanup, ...scenario } = await openCaseForCommentRefusal({
    admin: createSupabaseAdminClient(),
    browser,
    baseURL,
    workspaceSlug: e2eWorkerDb.workspaceSlug,
    ...e2eWorkerDb.primaryUser,
  });
  try {
    await expectOfflineCommentRefusal(scenario);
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
