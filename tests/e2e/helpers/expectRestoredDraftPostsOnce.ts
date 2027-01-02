import { expect } from "../fixtures/e2e.fixture";
import { getUserIdByEmail } from "../setup/e2eTestWorkspaceLifecycle";
import { getSupabaseUrlFromEnv } from "./supabaseEnv";
import { startSyncHost } from "./syncTestHost/startSyncHost";
import { SyncTestHostCase } from "./SyncTestHostCase";
import { SyncTestHostCaseOracles } from "./SyncTestHostCaseOracles";
import { MEDIUM_WAIT } from "./timeouts";
import type { createSupabaseAdminClient } from "./supabaseAdminClient";
import type { TestHost } from "./syncTestHost/startSyncHost";
import type {
  OpenSyncCasePageOptions,
  SeedSyncCaseContextResult,
} from "./SyncTestHostCase";
import type { BrowserContext, Page, Request } from "@playwright/test";

const COMMENT_TEXT = "called the clinic again";

/**
 * Where the first copy of the update is when it is posted again:
 * - `server`: the web app sent it straight to the server.
 * - `computer`: it still waits on this computer to be sent.
 * - `computer_and_server`: this computer sent it and downloaded it again.
 * - `refused`: this computer sent it, and keeps it because the server refused
 *   it.
 */
export type FirstPostLocation =
  | "server"
  | "computer"
  | "computer_and_server"
  | "refused";

/** Returns whether a page request stores a new comment. */
function _isCommentInsert({
  request,
  host,
}: Readonly<{ request: Request; host: TestHost | undefined }>): boolean {
  if (request.method() !== "POST") {
    return false;
  }
  const { origin, pathname } = new URL(request.url());
  const isSave = host
    ? origin === new URL(host.url).origin && pathname === "/request"
    : origin === new URL(getSupabaseUrlFromEnv()).origin &&
      pathname === "/rest/v1/rpc/sync_apply";
  return isSave && (request.postData() ?? "").includes(COMMENT_TEXT);
}

/**
 * Lets the next comment insert be stored, but cuts off the answer to the page.
 * The returned function waits until that happened and then lets every later
 * request through.
 */
async function _loseAnswerToNextCommentInsert(options: {
  page: Page;
  host: TestHost | undefined;
}): Promise<() => Promise<void>> {
  const { page, host } = options;
  const answeredStatus = Promise.withResolvers<number>();
  await page.route("**/*", async (route) => {
    if (!_isCommentInsert({ request: route.request(), host })) {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    await route.abort("connectionreset");
    answeredStatus.resolve(response.status());
  });
  return async () => {
    const status = await answeredStatus.promise;
    expect(status).toBeGreaterThanOrEqual(200);
    expect(status).toBeLessThan(300);
    await page.unrouteAll({ behavior: "wait" });
  };
}

/**
 * Sends the waiting update while the author has no access to the workspace, so
 * that the server refuses it. Another user holds the membership meanwhile.
 */
async function _sendWithoutAccess(
  options: Readonly<{
    admin: ReturnType<typeof createSupabaseAdminClient>;
    host: TestHost;
    setup: SeedSyncCaseContextResult;
    otherUserEmail: string;
  }>,
): Promise<void> {
  const { admin, host, setup, otherUserEmail } = options;
  const { workspaceId, ownerId } = setup;
  const otherUserId = await getUserIdByEmail({
    supabaseAdminClient: admin,
    email: otherUserEmail,
  });
  const moveMembership = async (users: { from: string; to: string }) => {
    await admin
      .from("workspace_memberships")
      .update({ user_id: users.to })
      .eq("workspace_id", workspaceId)
      .eq("user_id", users.from)
      .select("id")
      .single()
      .throwOnError();
  };
  await moveMembership({ from: ownerId, to: otherUserId });
  try {
    expect((await host.sendNext()).status.refusedCount).toBe(1);
  } finally {
    await moveMembership({ from: otherUserId, to: ownerId });
  }
}

async function _expectComposerText({
  page,
  text,
}: Readonly<{ page: Page; text: string }>): Promise<void> {
  await expect(page.getByLabel("Write an update", { exact: true })).toHaveText(
    text,
    { timeout: MEDIUM_WAIT },
  );
}

type RestoredDraftOptions = Omit<
  OpenSyncCasePageOptions,
  "casePath" | "host" | "withGate"
> & {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  workspaceSlug: string;
  firstPostLocation: FirstPostLocation;
  /** A user who is no member of the workspace. */
  otherUserEmail: string;
};

/** Starts the sync host of this computer, unless the web app posts. */
async function _startHostFor(
  options: Readonly<{
    firstPostLocation: FirstPostLocation;
    setup: SeedSyncCaseContextResult;
    baseURL: string | undefined;
  }>,
): Promise<TestHost | undefined> {
  const { firstPostLocation, setup, baseURL } = options;
  if (firstPostLocation === "server") {
    return undefined;
  }
  const host = await startSyncHost({
    workspaceId: setup.workspaceId,
    personId: setup.ownerId,
    allowedOrigin: baseURL ? new URL(baseURL).origin : undefined,
    pollIntervalMs: 0,
  });
  await host.pull();
  return host;
}

type DraftCase = RestoredDraftOptions & {
  page: Page;
  host: TestHost | undefined;
  setup: SeedSyncCaseContextResult;
};

/**
 * Posts an update whose answer is lost, brings its first copy to where the
 * case wants it, and reloads the page with the draft restored.
 */
async function _postWithLostAnswerAndReload(
  options: Readonly<DraftCase>,
): Promise<void> {
  const { page, host, setup, admin, firstPostLocation } = options;
  await expect(page.getByText("No activity on this case yet")).toBeVisible({
    timeout: MEDIUM_WAIT,
  });

  const waitForLostAnswer = await _loseAnswerToNextCommentInsert({
    page,
    host,
  });
  await SyncTestHostCase.postCaseComment({ page, text: COMMENT_TEXT });
  await waitForLostAnswer();
  await expect(
    page.getByRole("button", { name: "Post", exact: true }),
  ).toBeEnabled();
  await _expectComposerText({ page, text: COMMENT_TEXT });
  if (firstPostLocation === "computer_and_server") {
    const synced = await host!.sync();
    expect(synced.status).toMatchObject({ waitingCount: 0, refusedCount: 0 });
    expect(
      await SyncTestHostCaseOracles.countServerCaseComments({
        admin,
        individualId: setup.individualId,
      }),
    ).toBe(1);
  }
  if (firstPostLocation === "refused") {
    const { otherUserEmail } = options;
    await _sendWithoutAccess({ admin, host: host!, setup, otherUserEmail });
  }

  await page.reload({ waitUntil: "domcontentloaded" });
  await _expectComposerText({ page, text: COMMENT_TEXT });
  await SyncTestHostCase.expectCaseCommentCardCount({
    page,
    text: COMMENT_TEXT,
    count: firstPostLocation === "refused" ? 0 : 1,
  });
}

/** Posts the restored draft and asserts that one comment exists everywhere. */
async function _postAgainAndExpectOneComment(
  options: Readonly<DraftCase>,
): Promise<void> {
  const { page, host, setup, admin, firstPostLocation } = options;
  const postButton = page.getByRole("button", { name: "Post", exact: true });
  await postButton.click();
  await _expectComposerText({ page, text: "" });
  await expect(postButton).toBeDisabled();

  const synced = await host?.sync();
  if (synced) {
    expect(synced.status).toMatchObject({
      waitingCount: 0,
      refusedCount: firstPostLocation === "refused" ? 1 : 0,
    });
  }
  await page.reload({ waitUntil: "domcontentloaded" });
  await SyncTestHostCase.expectCaseCommentCardCount({
    page,
    text: COMMENT_TEXT,
    count: 1,
  });
  await _expectComposerText({ page, text: "" });
  expect(
    await SyncTestHostCaseOracles.countServerCaseComments({
      admin,
      individualId: setup.individualId,
    }),
  ).toBe(1);
}

/**
 * Posts an update whose answer never reaches the page, reloads the page, posts
 * the restored draft again and asserts that one comment exists everywhere. An
 * update that was refused meanwhile also stays in the queue of this computer.
 */
export async function expectRestoredDraftPostsOnce(
  options: Readonly<RestoredDraftOptions>,
): Promise<void> {
  const { admin, browser, baseURL, email, password } = options;
  let conceptId: string | undefined;
  let host: TestHost | undefined;
  let context: BrowserContext | undefined;
  try {
    const setup = await SyncTestHostCase.seedSyncCaseContext({
      admin,
      workspaceSlug: options.workspaceSlug,
      ownerEmail: email,
      caseTypeName: "E2E restored draft",
      recordName: "E2E Abena Owusu",
    });
    conceptId = setup.conceptId;
    const { firstPostLocation } = options;
    host = await _startHostFor({ firstPostLocation, setup, baseURL });
    const opened = await SyncTestHostCase.openSyncCasePage({
      browser,
      baseURL,
      casePath: setup.casePath,
      host,
      email,
      password,
    });
    context = opened.context;
    const draftCase = { ...options, page: opened.page, host, setup };
    await _postWithLostAnswerAndReload(draftCase);
    await _postAgainAndExpectOneComment(draftCase);
  } finally {
    await SyncTestHostCase.cleanupSyncCaseTest({
      contexts: [context],
      hosts: [host],
      admin,
      conceptId,
    });
  }
}
