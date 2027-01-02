import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "../fixtures/e2e.fixture";
import { runWithAdapterRestartHost } from "./runWithAdapterRestartHost/runWithAdapterRestartHost";
import { startSyncHost } from "./syncTestHost/startSyncHost";
import { SyncTestHostCase } from "./SyncTestHostCase";
import { SyncTestHostCaseOracles } from "./SyncTestHostCaseOracles";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { SyncPendingOutcome } from "../../../packages/shared/sync/src/bindCrud/bindCrud";
import type { createSupabaseAdminClient } from "./supabaseAdminClient";
import type { TestHost } from "./syncTestHost/startSyncHost";
import type {
  OpenSyncCasePageOptions,
  SeedSyncCaseContextResult,
} from "./SyncTestHostCase";
import type { BrowserContext, Page } from "@playwright/test";

const ADAPTER_COMMENT_TEXT = "adapter unconfirmed reply";

/** Vite module URLs for case adapter APIs used in browser callbacks. */
const SYNC_CASE_ADAPTER_MODULE_URLS = {
  /** Vite URL of the browser comment client module. */
  commentUrl: "/src/clients/comments/CommentClient.ts",
  /** Vite URL of the CRUD client that exposes pending outcomes. */
  crudUrl: "/shared/RdbCrudClient/createRdbCrudClient.ts",
};

type InsertAdapterCaseCommentResult = {
  id: Comment.Id;
  outcomes: readonly SyncPendingOutcome[];
};

type FailedAdapterCommit = {
  code: string;
  operationId: string | undefined;
  table: string | undefined;
};

/** Inserts via the browser comment client and reads pending outcomes. */
function _insertAdapterCaseComment(options: {
  page: Page;
  setup: Pick<SeedSyncCaseContextResult, "workspaceId" | "individualId">;
  text: string;
}): Promise<InsertAdapterCaseCommentResult> {
  return options.page.evaluate(
    async ({ commentUrl, crudUrl, workspaceId, individualId, text }) => {
      const { CommentClient } = (await import(
        commentUrl
      )) as typeof import("@/clients/comments/CommentClient");
      const { getSyncPendingOutcomesForTable } = (await import(
        crudUrl
      )) as typeof import("$/RdbCrudClient/createRdbCrudClient");
      const inserted = await CommentClient.insert({
        data: {
          workspaceId,
          individualId,
          body: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text }] }],
          },
          bodyText: text,
          bodySchemaVersion: 1,
        },
      });
      return {
        id: inserted.id,
        outcomes: await getSyncPendingOutcomesForTable("comments"),
      };
    },
    {
      ...SYNC_CASE_ADAPTER_MODULE_URLS,
      workspaceId: options.setup.workspaceId as Workspace.Id,
      individualId: options.setup.individualId as Individual.Id,
      text: options.text,
    },
  );
}

async function _readAdapterComment({
  page,
  id,
}: {
  page: Page;
  id: Comment.Id;
}) {
  return page.evaluate(
    async ({ commentUrl, crudUrl, commentId }) => {
      const { CommentClient } = (await import(
        commentUrl
      )) as typeof import("@/clients/comments/CommentClient");
      const { getSyncPendingOutcomesForTable } = (await import(
        crudUrl
      )) as typeof import("$/RdbCrudClient/createRdbCrudClient");
      return {
        comment: await CommentClient.getById({ id: commentId }),
        outcomes: await getSyncPendingOutcomesForTable("comments"),
      };
    },
    { ...SYNC_CASE_ADAPTER_MODULE_URLS, commentId: id },
  );
}

/** Builds a whole comment that no data store holds. */
function _makeMissingComment(
  setup: Pick<
    SeedSyncCaseContextResult,
    "workspaceId" | "individualId" | "ownerId"
  >,
): Comment.T {
  const text = "never saved";
  const now = new Date().toISOString();
  return {
    id: randomUUID() as Comment.Id,
    workspaceId: setup.workspaceId as Workspace.Id,
    individualId: setup.individualId as Individual.Id,
    authorUserId: setup.ownerId as User.Id,
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    },
    bodyText: text,
    bodySchemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    editedAt: undefined,
    deletedAt: undefined,
  };
}

async function _updateMissingAdapterComment(options: {
  page: Page;
  comment: Comment.T;
}): Promise<FailedAdapterCommit | undefined> {
  return options.page.evaluate(
    async ({ commentUrl, bindCrudUrl, comment }) => {
      const { CommentClient } = (await import(
        commentUrl
      )) as typeof import("@/clients/comments/CommentClient");
      const { isSyncBindError } = (await import(
        bindCrudUrl
      )) as typeof import("../../../packages/shared/sync/src/bindCrud/bindCrud");
      try {
        await CommentClient.update({
          from: comment,
          data: { bodyText: "missing" },
        });
        return undefined;
      } catch (error) {
        if (!isSyncBindError(error)) {
          throw error;
        }
        const { code, operationId, table } = error;
        return { code, operationId, table };
      }
    },
    {
      commentUrl: SYNC_CASE_ADAPTER_MODULE_URLS.commentUrl,
      bindCrudUrl: "/packages/shared/sync/src/bindCrud/bindCrud.ts",
      comment: options.comment,
    },
  );
}

async function _expectFailedAdapterCommit({
  page,
  host,
  setup,
}: {
  page: Page;
  host: TestHost;
  setup: SeedSyncCaseContextResult;
}): Promise<void> {
  const comment = _makeMissingComment(setup);
  const failure = await _updateMissingAdapterComment({ page, comment });
  expect(failure).toEqual({
    code: "local_commit_failed",
    operationId: expect.stringMatching(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    ),
    table: "comments",
  });
  await host.kill();
  await host.restart();
  await page.reload({ waitUntil: "domcontentloaded" });
  expect(await _readAdapterComment({ page, id: comment.id })).toEqual({
    comment: undefined,
    outcomes: [],
  });
}

async function _killAfterServerCommit({
  host,
  dir,
}: {
  host: TestHost;
  dir: string;
}) {
  const syncPromise = host.sync().catch(() => {
    // Killing the host at the barrier closes the in-flight request.
  });
  try {
    await expect
      .poll(
        () => {
          return existsSync(join(dir, "reached"));
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  } finally {
    await host.kill();
    await syncPromise;
  }
}

async function _expectUnconfirmedSend({
  page,
  host,
  setup,
}: {
  page: Page;
  host: TestHost;
  setup: SeedSyncCaseContextResult;
}): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "sync-comment-barrier-"));
  try {
    await host.restart({ barrier: { point: "after_server_commit", dir } });
    await page.reload({ waitUntil: "domcontentloaded" });
    const { id, outcomes } = await _insertAdapterCaseComment({
      page,
      setup,
      text: ADAPTER_COMMENT_TEXT,
    });
    const operationId = outcomes[0]?.operationId;
    expect(operationId).toBeDefined();
    expect(outcomes).toEqual([
      { operationId, state: "waiting", outcome: "queued_local" },
    ]);
    await _killAfterServerCommit({ host, dir });
    await host.restart();
    await page.reload({ waitUntil: "domcontentloaded" });
    const afterRestart = await _readAdapterComment({ page, id });
    expect(afterRestart.comment?.bodyText).toBe(ADAPTER_COMMENT_TEXT);
    expect(afterRestart.outcomes).toEqual([
      { operationId, state: "sending", outcome: "unconfirmed_send" },
    ]);
    expect(await host.getPendingOutcomes()).toEqual(afterRestart.outcomes);
    await host.sync();
    const confirmed = await _readAdapterComment({ page, id });
    expect(confirmed.comment?.bodyText).toBe(ADAPTER_COMMENT_TEXT);
    expect(confirmed.outcomes).toEqual([]);
    return id;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function _expectOneCreatedComment(
  options: Parameters<
    typeof SyncTestHostCaseOracles.readCommentActivityAudit
  >[0],
): Promise<void> {
  expect(await SyncTestHostCaseOracles.countServerCaseComments(options)).toBe(
    1,
  );
  const audit = await SyncTestHostCaseOracles.readCommentActivityAudit(options);
  expect(audit.created).toHaveLength(1);
}

async function _startAdapterRestartHost(options: {
  setup: SeedSyncCaseContextResult;
  baseURL: string | undefined;
}): Promise<TestHost> {
  return startSyncHost({
    workspaceId: options.setup.workspaceId,
    personId: options.setup.ownerId,
    allowedOrigin: options.baseURL
      ? new URL(options.baseURL).origin
      : undefined,
    pollIntervalMs: 0,
  });
}

/** Exercises pending outcomes through the actual browser comment adapter. */
export async function expectCommentAdapterRestartOutcomes(
  options: Omit<OpenSyncCasePageOptions, "casePath" | "host" | "withGate"> & {
    admin: ReturnType<typeof createSupabaseAdminClient>;
    workspaceSlug: string;
  },
): Promise<void> {
  const { admin, workspaceSlug, baseURL } = options;
  const setup = await SyncTestHostCase.seedSyncCaseContext({
    admin,
    workspaceSlug,
    ownerEmail: options.email,
    caseTypeName: "E2E pending comment outcomes",
    recordName: "E2E pending comment case",
  });
  let context: BrowserContext | undefined;
  await runWithAdapterRestartHost({
    startHost: () => {
      return _startAdapterRestartHost({ setup, baseURL });
    },
    run: async (host) => {
      await host.pull();
      const { page, context: offlineContext } =
        await SyncTestHostCase.openSyncCasePage({
          ...options,
          casePath: setup.casePath,
          host,
        });
      context = offlineContext;
      await _expectFailedAdapterCommit({ page, host, setup });
      const commentId = await _expectUnconfirmedSend({ page, host, setup });
      const { individualId } = setup;
      await _expectOneCreatedComment({ admin, individualId, commentId });
    },
    cleanup: () => {
      return SyncTestHostCase.cleanupSyncCaseTest({
        contexts: [context],
        hosts: [],
        admin,
        conceptId: setup.conceptId,
      });
    },
  });
}
