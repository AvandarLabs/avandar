/* oxlint-disable max-lines -- Self-contained projection, zero app imports */
const SYNC_TEST_HOST_GLOBAL_KEY = "__AVANDAR_SYNC_TEST_HOST__" as const;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RFC3339_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}(?::?\d{2})?)$/i;
const EVENT_KINDS = new Set([
  "comment_created",
  "comment_edited",
  "comment_deleted",
]);
const EVENT_SOURCES = new Set(["avandar", "external"]);

/** JSON value shape stored in synced rows. */
export type CaseProjectionJson =
  | string
  | number
  | boolean
  | null
  | { [key: string]: CaseProjectionJson | undefined }
  | CaseProjectionJson[];

/** Supported activity event kinds in the case activity feed. */
export type CaseActivityEventKind =
  | "comment_created"
  | "comment_edited"
  | "comment_deleted";

/** Supported activity event origins in the case activity feed. */
export type CaseActivityEventSource = "avandar" | "external";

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

/** Camel-cased comment shape returned by standalone `caseProjection`. */
export type CaseActivityProjectedComment = {
  authorUserId: string | undefined;
  body: CaseProjectionJson | undefined;
  bodySchemaVersion: number;
  bodyText: string | undefined;
  createdAt: string;
  deletedAt: string | undefined;
  editedAt: string | undefined;
  id: string;
  individualId: string;
  updatedAt: string;
  workspaceId: string;
};

/** Camel-cased feed entry returned by standalone `caseProjection`. */
export type CaseActivityProjectedEntry = {
  actorUserId: string | undefined;
  commentId: string | undefined;
  id: string;
  individualId: string;
  kind: CaseActivityEventKind;
  occurredAt: string;
  payload: Readonly<Record<string, unknown>>;
  payloadVersion: number;
  recordedAt: string;
  source: CaseActivityEventSource;
  workspaceId: string;
  comment: CaseActivityProjectedComment | undefined;
  reactions: never[];
};

/** Page returned by standalone `caseProjection`, oldest entry first. */
export type CaseActivityProjectedPage = {
  entries: CaseActivityProjectedEntry[];
  hasMore: boolean;
};

type ParsedUtcInstant = { epochSeconds: bigint; subsecNanos: number };
type RawRow = Readonly<Record<string, unknown>>;
type TestHostRegistry = {
  host?: CaseProjectionSyncHost;
  getHostForTable?: (tableName: string) => CaseProjectionSyncHost | undefined;
};

const OBSERVED_HOSTS = new WeakSet<CaseProjectionSyncHost>();

function _isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _parseRfc3339Utc(timestamp: string): ParsedUtcInstant | undefined {
  const matched = RFC3339_PATTERN.exec(timestamp);
  if (!matched) {
    return undefined;
  }
  const [, yr, mo, dy, hr, mi, sc, frac = "", offset = "Z"] = matched;
  let offsetSec = 0n;
  if (offset !== "Z" && offset !== "z") {
    const digits = offset.slice(1).replace(":", "");
    const offH = Number(digits.slice(0, 2));
    const offM = digits.length === 4 ? Number(digits.slice(2, 4)) : 0;
    const badLen = digits.length !== 2 && digits.length !== 4;
    if (badLen || offH > 23 || offM > 59) {
      return undefined;
    }
    const sign = offset[0] === "+" ? 1n : -1n;
    offsetSec = sign * BigInt(offH * 3_600 + offM * 60);
  }
  const ms = Date.UTC(
    Number(yr),
    Number(mo) - 1,
    Number(dy),
    Number(hr),
    Number(mi),
    Number(sc),
  );
  if (!Number.isFinite(ms)) {
    return undefined;
  }
  return {
    epochSeconds: BigInt(Math.trunc(ms / 1_000)) - offsetSec,
    subsecNanos: Number(frac.padEnd(9, "0")),
  };
}

function _cmpTs(options: { left: string; right: string }): number {
  const lhs = _parseRfc3339Utc(options.left);
  const rhs = _parseRfc3339Utc(options.right);
  if (!lhs || !rhs) {
    if (options.left === options.right) {
      return 0;
    }
    return options.left < options.right ? -1 : 1;
  }
  if (lhs.epochSeconds !== rhs.epochSeconds) {
    return lhs.epochSeconds < rhs.epochSeconds ? -1 : 1;
  }
  if (lhs.subsecNanos !== rhs.subsecNanos) {
    return lhs.subsecNanos < rhs.subsecNanos ? -1 : 1;
  }
  return 0;
}

function _cmpKeyset(options: {
  left: CaseActivityCursor;
  right: CaseActivityCursor;
}): number {
  const occurred = _cmpTs({
    left: options.left.occurredAt,
    right: options.right.occurredAt,
  });
  if (occurred !== 0) {
    return occurred;
  }
  const recorded = _cmpTs({
    left: options.left.recordedAt,
    right: options.right.recordedAt,
  });
  if (recorded !== 0) {
    return recorded;
  }
  const leftId = options.left.id.toLowerCase();
  const rightId = options.right.id.toLowerCase();
  if (leftId !== rightId) {
    return leftId < rightId ? -1 : 1;
  }
  return 0;
}

function _str(options: { row: RawRow; field: string }): string {
  const value = options.row[options.field];
  if (typeof value !== "string") {
    throw new Error(`Expected string for ${options.field}.`);
  }
  return value;
}

function _optStr(options: { row: RawRow; field: string }): string | null {
  const value = options.row[options.field];
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error(`Expected string or null for ${options.field}.`);
  }
  return value;
}

function _num(options: { row: RawRow; field: string }): number {
  const value = options.row[options.field];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Expected finite number for ${options.field}.`);
  }
  return value;
}

function _parseCommentRow(raw: unknown): CaseActivityRawCommentRow {
  if (!_isRecord(raw)) {
    throw new Error("Expected object for synced comment row.");
  }
  const id = _str({ row: raw, field: "id" });
  if (!UUID_PATTERN.test(id)) {
    throw new Error("Invalid comment id in synced row.");
  }
  return {
    id,
    workspace_id: _str({ row: raw, field: "workspace_id" }),
    individual_id: _optStr({ row: raw, field: "individual_id" }),
    author_user_id: _optStr({ row: raw, field: "author_user_id" }),
    body: (raw.body ?? null) as CaseProjectionJson | null,
    body_schema_version: _num({ row: raw, field: "body_schema_version" }),
    body_text: _optStr({ row: raw, field: "body_text" }),
    created_at: _str({ row: raw, field: "created_at" }),
    updated_at: _str({ row: raw, field: "updated_at" }),
    edited_at: _optStr({ row: raw, field: "edited_at" }),
    deleted_at: _optStr({ row: raw, field: "deleted_at" }),
  };
}

function _parseEventRow(raw: unknown): CaseActivityRawEventRow {
  if (!_isRecord(raw)) {
    throw new Error("Expected object for synced activity_events row.");
  }
  const kind = _str({ row: raw, field: "kind" });
  const source = _str({ row: raw, field: "source" });
  if (!EVENT_KINDS.has(kind) || !EVENT_SOURCES.has(source)) {
    throw new Error("Unsupported activity event kind or source.");
  }
  return {
    id: _str({ row: raw, field: "id" }),
    workspace_id: _str({ row: raw, field: "workspace_id" }),
    individual_id: _optStr({ row: raw, field: "individual_id" }),
    kind: kind as CaseActivityEventKind,
    source: source as CaseActivityEventSource,
    actor_user_id: _optStr({ row: raw, field: "actor_user_id" }),
    comment_id: _optStr({ row: raw, field: "comment_id" }),
    occurred_at: _str({ row: raw, field: "occurred_at" }),
    recorded_at: _str({ row: raw, field: "recorded_at" }),
    payload: (raw.payload ?? {}) as CaseProjectionJson,
    payload_version: _num({ row: raw, field: "payload_version" }),
  };
}

function _mapJoinedRowToProjectedEntry(
  row: Readonly<CaseActivityJoinedRow>,
): CaseActivityProjectedEntry {
  const src = row.comment;
  const comment = src
    ? {
        authorUserId: src.author_user_id ?? undefined,
        body: src.body ?? undefined,
        bodySchemaVersion: src.body_schema_version,
        bodyText: src.body_text ?? undefined,
        createdAt: src.created_at,
        deletedAt: src.deleted_at ?? undefined,
        editedAt: src.edited_at ?? undefined,
        id: src.id,
        individualId: src.individual_id ?? "",
        updatedAt: src.updated_at,
        workspaceId: src.workspace_id,
      }
    : undefined;
  return {
    actorUserId: row.actor_user_id ?? undefined,
    commentId: row.comment_id ?? undefined,
    id: row.id,
    individualId: row.individual_id ?? "",
    kind: row.kind,
    occurredAt: row.occurred_at,
    payload: _isRecord(row.payload) ? row.payload : {},
    payloadVersion: row.payload_version,
    recordedAt: row.recorded_at,
    source: row.source,
    workspaceId: row.workspace_id,
    comment,
    reactions: [],
  };
}

function _combineRows(options: {
  events: readonly CaseActivityRawEventRow[];
  comments: readonly CaseActivityRawCommentRow[];
  includePending: boolean;
}): CaseActivityJoinedRow[] {
  const byId = new Map(
    options.comments.map((item) => {
      return [item.id.toLowerCase(), item] as const;
    }),
  );
  const createdIds = new Set(
    options.events.flatMap((ev) => {
      return ev.kind === "comment_created" && ev.comment_id !== null
        ? [ev.comment_id.toLowerCase()]
        : [];
    }),
  );
  const server = options.events.map((ev): CaseActivityJoinedRow => {
    const matched = ev.comment_id
      ? byId.get(ev.comment_id.toLowerCase())
      : undefined;
    return { ...ev, comment: matched ? { ...matched, reactions: [] } : null };
  });
  if (!options.includePending) {
    return server;
  }
  const pending = options.comments
    .filter((item) => {
      return !createdIds.has(item.id.toLowerCase());
    })
    .map((item): CaseActivityJoinedRow => {
      return {
        id: item.id,
        workspace_id: item.workspace_id,
        individual_id: item.individual_id,
        kind: "comment_created",
        source: "avandar",
        actor_user_id: item.author_user_id,
        comment_id: item.id,
        occurred_at: item.created_at,
        recorded_at: item.created_at,
        payload: {},
        payload_version: 1,
        comment: { ...item, reactions: [] },
      };
    });
  return [...server, ...pending];
}

function _paginateDescending(options: {
  rows: readonly CaseActivityJoinedRow[];
  before: CaseActivityCursor | undefined;
  limit: number;
}): { rows: CaseActivityJoinedRow[]; hasMore: boolean } {
  const toCursor = (row: CaseActivityJoinedRow): CaseActivityCursor => {
    return {
      occurredAt: row.occurred_at,
      recordedAt: row.recorded_at,
      id: row.id,
    };
  };
  const cursor = options.before;
  const filtered = cursor
    ? options.rows.filter((row) => {
        return _cmpKeyset({ left: toCursor(row), right: cursor }) < 0;
      })
    : [...options.rows];
  const desc = filtered.sort((left, right) => {
    return _cmpKeyset({ left: toCursor(right), right: toCursor(left) });
  });
  const limit = Math.max(0, options.limit);
  return { hasMore: desc.length > limit, rows: desc.slice(0, limit).reverse() };
}

/** Subscribes once per `SyncHost` and invalidates on feed table changes. */
export function observeCaseActivityHost(options: {
  host: Readonly<CaseProjectionSyncHost>;
  onInvalidate: () => void;
}): void {
  if (OBSERVED_HOSTS.has(options.host)) {
    return;
  }
  OBSERVED_HOSTS.add(options.host);
  options.host.observe((_seq, tables) => {
    if (tables.includes("comments") || tables.includes("activity_events")) {
      options.onInvalidate();
    }
  });
}

/** Creates a case activity projection bound to a `SyncHost` and row mapper. */
export function createCaseProjection<TEntry>(options: {
  host: Readonly<CaseProjectionSyncHost>;
  mapRow: (row: CaseActivityJoinedRow) => TEntry;
}): (
  input: Readonly<CaseActivityPageInput>,
) => Promise<{ entries: TEntry[]; hasMore: boolean }> {
  return async (input) => {
    if (input.kinds.length === 0) {
      return { entries: [], hasMore: false };
    }
    const caseFilter = {
      column: "individual_id",
      op: { type: "eq" as const, value: input.individualId },
    };
    const [rawEvents, rawComments] = await Promise.all([
      options.host.request({
        table: "activity_events",
        filters: [
          caseFilter,
          { column: "kind", op: { type: "in", value: [...input.kinds] } },
        ],
      }),
      options.host.request({ table: "comments", filters: [caseFilter] }),
    ]);
    if (!Array.isArray(rawEvents) || !Array.isArray(rawComments)) {
      throw new Error(
        "Sync host did not return row arrays for case activity projection.",
      );
    }
    const page = _paginateDescending({
      rows: _combineRows({
        events: rawEvents.map(_parseEventRow),
        comments: rawComments.map(_parseCommentRow),
        includePending: input.kinds.includes("comment_created"),
      }),
      before: input.before,
      limit: input.limit,
    });
    return { hasMore: page.hasMore, entries: page.rows.map(options.mapRow) };
  };
}

/**
 * Projects one case activity feed page from the injected local sync test host,
 * preserving RFC 3339 keyset precision and replacing pending comment entries
 * with trigger-written `activity_events` rows once pulled.
 */
export function caseProjection(
  input: Readonly<CaseActivityPageInput>,
): Promise<CaseActivityProjectedPage> {
  const registry = (
    globalThis as Partial<
      Record<typeof SYNC_TEST_HOST_GLOBAL_KEY, TestHostRegistry>
    >
  )[SYNC_TEST_HOST_GLOBAL_KEY];
  const host = registry?.getHostForTable
    ? (registry.getHostForTable("activity_events") ??
      registry.getHostForTable("comments"))
    : registry?.host;
  if (!host) {
    throw new Error(
      "No injected sync test host is registered for caseProjection.",
    );
  }
  return createCaseProjection({
    host,
    mapRow: _mapJoinedRowToProjectedEntry,
  })(input);
}
