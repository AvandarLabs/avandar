import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createCaseProjection } from "../../../packages/shared/sync/test-host/caseProjection";
import { expect } from "../fixtures/e2e.fixture";
import {
  getSupabaseAnonKeyFromEnv,
  getSupabaseUrlFromEnv,
} from "./supabaseEnv";
import type { SyncRow } from "../../../packages/shared/sync/src/bindCrud";
import type {
  CaseActivityCursor,
  CaseActivityJoinedRow,
} from "../../../packages/shared/sync/test-host/caseProjection";
import type { createSupabaseAdminClient } from "./supabaseAdminClient";
import type { TestHost } from "./syncTestHost";
import type { SeedSyncCaseContextResult } from "./syncTestHostCaseHelpers";

/** Database oracle summary for a synced comment's events and edit revision. */
export type SyncedCommentAuditResult = {
  created: Array<{
    source: string;
    actor_user_id: string | null;
    payload: unknown;
  }>;
  editedCount: number;
  revision: { id: string; reason: string; body_text: string | null } | null;
};

/** Reads visible case counts directly as an authenticated user under RLS. */
export async function readNormalCaseActivity(options: {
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
    email: options.email,
    password: options.password,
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
    client
      .from("comments")
      .select("id")
      .eq("individual_id", options.individualId),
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

/** Reads server activity events and edit revision rows for a synced comment. */
export async function readCommentActivityAudit(options: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  individualId: string;
  commentId: string;
}): Promise<SyncedCommentAuditResult> {
  const { data: events } = await options.admin
    .from("activity_events")
    .select("id, kind, source, actor_user_id, comment_id, payload")
    .eq("individual_id", options.individualId)
    .eq("comment_id", options.commentId)
    .throwOnError();
  const created = events.filter((ev) => {
    return ev.kind === "comment_created";
  });
  const edited = events.filter((ev) => {
    return ev.kind === "comment_edited";
  });
  const revId = String(
    (edited[0]?.payload as Record<string, unknown> | null)?.revision_id ?? "",
  );
  if (revId === "") {
    return { created, editedCount: edited.length, revision: null };
  }
  const { data: revision } = await options.admin
    .from("comment_revisions")
    .select("id, reason, body_text")
    .eq("id", revId)
    .single()
    .throwOnError();
  return { created, editedCount: edited.length, revision };
}

/** Reads all local `comments` rows for one case from a running `TestHost`. */
export function readLocalCaseComments(options: {
  host: TestHost;
  individualId: string;
}): Promise<readonly SyncRow[]> {
  return options.host.read({
    table: "comments",
    filters: [
      {
        column: "individual_id",
        op: { type: "eq", value: options.individualId },
      },
    ],
  });
}

/** Queries the local case activity projection for `comment_created` events. */
export function readProjectedCaseComments(options: {
  host: TestHost;
  individualId: string;
  before?: CaseActivityCursor;
}): Promise<{ entries: CaseActivityJoinedRow[]; hasMore: boolean }> {
  const projection = createCaseProjection({
    host: options.host.asSyncHost(),
    mapRow: (row) => {
      return row;
    },
  });
  return projection({
    individualId: options.individualId,
    kinds: ["comment_created"],
    limit: 50,
    before: options.before,
  });
}

/** Builds a comment insert `Operation` for access-denial E2E checks. */
export function makeDeniedCommentOperation(options: {
  workspaceId: string;
  individualId: string;
}): {
  operationId: string;
  workspaceId: string;
  changes: ReadonlyArray<{
    table: "comments";
    key: string;
    kind: "insert";
    data: Record<string, unknown>;
  }>;
} {
  const deniedId = randomUUID();
  return {
    operationId: randomUUID(),
    workspaceId: options.workspaceId,
    changes: [
      {
        table: "comments",
        key: deniedId,
        kind: "insert",
        data: {
          id: deniedId,
          workspace_id: options.workspaceId,
          individual_id: options.individualId,
          body: {
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "no" }] },
            ],
          },
          body_text: "no",
          body_schema_version: 1,
        },
      },
    ],
  };
}

/** Counts server-persisted comments for one case via the admin client. */
export async function countServerCaseComments(options: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  individualId: string;
}): Promise<number | null> {
  const { count } = await options.admin
    .from("comments")
    .select("id", { count: "exact", head: true })
    .eq("individual_id", options.individualId)
    .throwOnError();
  return count;
}

/** Checks the server's audit trail for the initial comment and its edit. */
export async function expectCommentEditAudit(options: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  setup: Pick<SeedSyncCaseContextResult, "individualId" | "ownerId">;
  commentId: string;
}): Promise<void> {
  const { admin, setup, commentId } = options;
  const audit = await readCommentActivityAudit({
    admin,
    individualId: setup.individualId,
    commentId,
  });
  expect(audit.created).toHaveLength(1);
  expect(audit.created[0]).toMatchObject({
    source: "avandar",
    actor_user_id: setup.ownerId,
    payload: {},
  });
  expect(audit.editedCount).toBe(1);
  expect(audit.revision).toMatchObject({ reason: "edit", body_text: "first" });
}
