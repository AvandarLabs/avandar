// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import type {
  CASE_ACTIVITY_EVENT_KINDS,
  CASE_ACTIVITY_EVENT_SOURCES,
} from "./CaseProjection.constants.ts";

/** JSON value shape stored in synced rows. */
export type CaseProjectionJson =
  | string
  | number
  | boolean
  | null
  | { [key: string]: CaseProjectionJson | undefined }
  | CaseProjectionJson[];

/** Supported activity event kinds in the case activity feed. */
export type CaseActivityEventKind = (typeof CASE_ACTIVITY_EVENT_KINDS)[number];

/** Supported activity event origins in the case activity feed. */
export type CaseActivityEventSource =
  (typeof CASE_ACTIVITY_EVENT_SOURCES)[number];

/** Exact keyset cursor for case activity page queries. */
export type CaseActivityCursor = {
  occurredAt: string;
  recordedAt: string;
  id: string;
};

/** Input shape matching `ActivityEventClient.getCaseActivityPage`. */
export type CaseActivityPageInput<
  TKind extends string = CaseActivityEventKind,
> = {
  individualId: string;
  kinds: readonly TKind[];
  limit: number;
  before: CaseActivityCursor | undefined;
};

/** Structural `SyncHost` surface consumed by the test read projection. */
export type CaseProjectionSyncHost = {
  request: (query: {
    table: string;
    filters?: ReadonlyArray<{
      column: string;
      op:
        | { type: "eq"; value: unknown }
        | { type: "in"; value: readonly unknown[] };
    }>;
  }) => Promise<unknown>;
  observe: (listener: (seq: number, tables: string[]) => void) => () => void;
};

/** Database-shaped `activity_events` row stored by the local sync host. */
export type CaseActivityRawEventRow = {
  actor_user_id: string | null;
  comment_id: string | null;
  id: string;
  individual_id: string | null;
  kind: CaseActivityEventKind;
  occurred_at: string;
  payload: CaseProjectionJson;
  payload_version: number;
  recorded_at: string;
  source: CaseActivityEventSource;
  workspace_id: string;
};

/** Database-shaped `comments` row stored by the local sync host. */
export type CaseActivityRawCommentRow = {
  author_user_id: string | null;
  body: CaseProjectionJson | null;
  body_schema_version: number;
  body_text: string | null;
  created_at: string;
  deleted_at: string | null;
  edited_at: string | null;
  id: string;
  individual_id: string | null;
  updated_at: string;
  workspace_id: string;
};

/** Joined database-shaped feed row matching the activity RPC selection. */
export type CaseActivityJoinedRow = CaseActivityRawEventRow & {
  comment: (CaseActivityRawCommentRow & { reactions: never[] }) | null;
};
