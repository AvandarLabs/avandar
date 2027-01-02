/** The comment rows and the test sync host of `createRdbCrudClient` tests. */
import { bindCrud } from "@avandar/sync";
import {
  TEST_AUTHOR_ID,
  TEST_BASE_TIMESTAMP,
  TEST_COMMENT_ID,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import { vi } from "vitest";
import { CommentParsers } from "$/models/comments/Comment/Comment.ts";
import { SYNC_TEST_HOST_GLOBAL_KEY } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { Comment } from "$/models/comments/Comment/Comment.ts";
import type { Individual } from "$/models/ontology/Individual/Individual.ts";
import type { User } from "$/models/User/User.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { SyncCrudFunctions, SyncHost } from "@avandar/sync";

/** The types of the comment client under test. */
export type CommentCrudTypes = {
  modelName: "Comment";
  tableName: "comments";
  dbTablePrimaryKey: "id";
  modelPrimaryKeyType: Comment.Id;
  DBRead: Comment.T<"DBRead">;
  DBInsert: Comment.T<"DBInsert">;
  DBUpdate: Comment.T<"DBUpdate">;
  Read: Comment.T<"Read">;
  Insert: Comment.T<"Insert">;
  Update: Comment.T<"Update">;
};

/** The workspace of the comment. */
export const WORKSPACE_ID = TEST_WORKSPACE_ID as Workspace.Id;
/** The case that the comment is on. */
export const INDIVIDUAL_ID = TEST_INDIVIDUAL_ID as Individual.Id;
/** The author of the comment. */
export const AUTHOR_ID = TEST_AUTHOR_ID as User.Id;
/** The ID of the comment. */
export const COMMENT_ID = TEST_COMMENT_ID as Comment.Id;

/** Builds the stored row of a comment. */
export function buildDbCommentRow(
  overrides: Partial<Comment.T<"DBRead">> = {},
): Comment.T<"DBRead"> {
  return {
    id: COMMENT_ID,
    workspace_id: WORKSPACE_ID,
    individual_id: INDIVIDUAL_ID,
    author_user_id: AUTHOR_ID,
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "ok" }] }],
    },
    body_text: "ok",
    body_schema_version: 1,
    created_at: TEST_BASE_TIMESTAMP,
    updated_at: TEST_BASE_TIMESTAMP,
    edited_at: null,
    deleted_at: null,
    ...overrides,
  };
}

/** Injects a test sync host, or removes the injected one. */
export function setGlobalTestHost(
  registry: SyncTestHostRegistry | undefined,
): void {
  if (registry === undefined) {
    vi.unstubAllGlobals();
    return;
  }
  vi.stubGlobal(SYNC_TEST_HOST_GLOBAL_KEY, registry);
}

/** Binds the comment model to a sync host. */
export function bindCommentCrud(
  host: SyncHost,
): SyncCrudFunctions<CommentCrudTypes> {
  return bindCrud<CommentCrudTypes>(
    {
      modelName: "Comment",
      tableName: "comments",
      dbTablePrimaryKey: "id",
      parsers: CommentParsers,
    },
    host,
  );
}
