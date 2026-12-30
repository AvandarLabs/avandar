import { makeMap } from "@avandar/utils";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import {
  CASE_ACTIVITY_EVENT_KINDS,
  CASE_ACTIVITY_EVENT_SOURCES,
} from "./CaseProjection.constants.ts";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import { observeCaseActivityHost } from "./observeCaseActivityHost.ts";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import type {
  CaseActivityCursor,
  CaseActivityEventKind,
  CaseActivityEventSource,
  CaseActivityJoinedRow,
  CaseActivityPageInput,
  CaseActivityRawCommentRow,
  CaseActivityRawEventRow,
  CaseProjectionJson,
  CaseProjectionSyncHost,
} from "./CaseProjection.types.ts";

export type {
  CaseActivityCursor,
  CaseActivityEventKind,
  CaseActivityEventSource,
  CaseActivityJoinedRow,
  CaseActivityPageInput,
  CaseActivityRawCommentRow,
  CaseActivityRawEventRow,
  CaseProjectionJson,
  CaseProjectionSyncHost,
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RFC3339_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}(?::?\d{2})?)$/i;
type ParsedUtcInstant = { epochSeconds: bigint; subsecNanos: number };
type RawRow = Readonly<Record<string, unknown>>;

function _isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _parseRfc3339Utc(timestamp: string): ParsedUtcInstant | undefined {
  const matched = RFC3339_PATTERN.exec(timestamp);
  if (!matched) {
    return undefined;
  }
  const [, yr, mo, dy, hr, mi, sc, frac = "", offset = "Z"] = matched;
  const offsetSec = (() => {
    if (offset === "Z" || offset === "z") {
      return 0n;
    }
    const digits = offset.slice(1).replace(":", "");
    const offH = Number(digits.slice(0, 2));
    const offM = digits.length === 4 ? Number(digits.slice(2, 4)) : 0;
    const badLen = digits.length !== 2 && digits.length !== 4;
    if (badLen || offH > 23 || offM > 59) {
      return undefined;
    }
    const sign = offset[0] === "+" ? 1n : -1n;
    return sign * BigInt(offH * 3_600 + offM * 60);
  })();
  if (offsetSec === undefined) {
    return undefined;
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

function _compareTimestamps(options: { left: string; right: string }): number {
  const lhs = _parseRfc3339Utc(options.left);
  const rhs = _parseRfc3339Utc(options.right);
  if (!lhs || !rhs) {
    const unequalOrder = options.left < options.right ? -1 : 1;
    return options.left === options.right ? 0 : unequalOrder;
  }
  if (lhs.epochSeconds !== rhs.epochSeconds) {
    return lhs.epochSeconds < rhs.epochSeconds ? -1 : 1;
  }
  if (lhs.subsecNanos !== rhs.subsecNanos) {
    return lhs.subsecNanos < rhs.subsecNanos ? -1 : 1;
  }
  return 0;
}

function _compareCursors(options: {
  left: CaseActivityCursor;
  right: CaseActivityCursor;
}): number {
  return (
    _compareTimestamps({
      left: options.left.occurredAt,
      right: options.right.occurredAt,
    }) ||
    _compareTimestamps({
      left: options.left.recordedAt,
      right: options.right.recordedAt,
    }) ||
    (() => {
      const leftId = options.left.id.toLowerCase();
      const rightId = options.right.id.toLowerCase();
      const unequalOrder = leftId < rightId ? -1 : 1;
      return leftId === rightId ? 0 : unequalOrder;
    })()
  );
}

function _getStringField(options: { row: RawRow; field: string }): string {
  const value = options.row[options.field];
  if (typeof value !== "string") {
    throw new Error(`Expected string for ${options.field}.`);
  }
  return value;
}

function _getNullableStringField(options: {
  row: RawRow;
  field: string;
}): string | null {
  const value = options.row[options.field];
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error(`Expected string or null for ${options.field}.`);
  }
  return value;
}

function _getNumberField(options: { row: RawRow; field: string }): number {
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
  const id = _getStringField({ row: raw, field: "id" });
  if (!UUID_PATTERN.test(id)) {
    throw new Error("Invalid comment id in synced row.");
  }
  return {
    id,
    workspace_id: _getStringField({ row: raw, field: "workspace_id" }),
    individual_id: _getNullableStringField({
      row: raw,
      field: "individual_id",
    }),
    author_user_id: _getNullableStringField({
      row: raw,
      field: "author_user_id",
    }),
    body: (raw.body ?? null) as CaseProjectionJson | null,
    body_schema_version: _getNumberField({
      row: raw,
      field: "body_schema_version",
    }),
    body_text: _getNullableStringField({ row: raw, field: "body_text" }),
    created_at: _getStringField({ row: raw, field: "created_at" }),
    updated_at: _getStringField({ row: raw, field: "updated_at" }),
    edited_at: _getNullableStringField({ row: raw, field: "edited_at" }),
    deleted_at: _getNullableStringField({ row: raw, field: "deleted_at" }),
  };
}

function _isEventKind(value: string): value is CaseActivityEventKind {
  return CASE_ACTIVITY_EVENT_KINDS.some((kind) => {
    return kind === value;
  });
}

function _isEventSource(value: string): value is CaseActivityEventSource {
  return CASE_ACTIVITY_EVENT_SOURCES.some((source) => {
    return source === value;
  });
}

function _parseEventRow(raw: unknown): CaseActivityRawEventRow {
  if (!_isRecord(raw)) {
    throw new Error("Expected object for synced activity_events row.");
  }
  const kind = _getStringField({ row: raw, field: "kind" });
  const source = _getStringField({ row: raw, field: "source" });
  if (!_isEventKind(kind) || !_isEventSource(source)) {
    throw new Error("Unsupported activity event kind or source.");
  }
  return {
    id: _getStringField({ row: raw, field: "id" }),
    workspace_id: _getStringField({ row: raw, field: "workspace_id" }),
    individual_id: _getNullableStringField({
      row: raw,
      field: "individual_id",
    }),
    kind,
    source,
    actor_user_id: _getNullableStringField({
      row: raw,
      field: "actor_user_id",
    }),
    comment_id: _getNullableStringField({ row: raw, field: "comment_id" }),
    occurred_at: _getStringField({ row: raw, field: "occurred_at" }),
    recorded_at: _getStringField({ row: raw, field: "recorded_at" }),
    payload: (raw.payload ?? {}) as CaseProjectionJson,
    payload_version: _getNumberField({ row: raw, field: "payload_version" }),
  };
}

function _joinServerEventRows(options: {
  events: readonly CaseActivityRawEventRow[];
  commentsById: ReadonlyMap<string, CaseActivityRawCommentRow>;
}): { rows: CaseActivityJoinedRow[]; createdIds: Set<string> } {
  const createdIds = new Set<string>();
  const rows = options.events.map((ev): CaseActivityJoinedRow => {
    if (ev.kind === "comment_created" && ev.comment_id !== null) {
      createdIds.add(ev.comment_id.toLowerCase());
    }
    const matched = ev.comment_id
      ? options.commentsById.get(ev.comment_id.toLowerCase())
      : undefined;
    return { ...ev, comment: matched ? { ...matched, reactions: [] } : null };
  });
  return { createdIds, rows };
}

function _makePendingJoinedRows(options: {
  comments: readonly CaseActivityRawCommentRow[];
  createdIds: ReadonlySet<string>;
}): CaseActivityJoinedRow[] {
  return options.comments.flatMap((item): CaseActivityJoinedRow[] => {
    if (options.createdIds.has(item.id.toLowerCase())) {
      return [];
    }
    return [
      {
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
      },
    ];
  });
}

function _combineRows(options: {
  events: readonly CaseActivityRawEventRow[];
  comments: readonly CaseActivityRawCommentRow[];
  includePending: boolean;
}): CaseActivityJoinedRow[] {
  const commentsById = makeMap(options.comments, {
    keyFn: (comment) => {
      return comment.id.toLowerCase();
    },
  });
  const joined = _joinServerEventRows({
    commentsById,
    events: options.events,
  });
  if (!options.includePending) {
    return joined.rows;
  }
  return [
    ...joined.rows,
    ..._makePendingJoinedRows({
      comments: options.comments,
      createdIds: joined.createdIds,
    }),
  ];
}

function _paginateDescending(options: {
  rows: readonly CaseActivityJoinedRow[];
  before: CaseActivityCursor | undefined;
  limit: number;
}): { rows: CaseActivityJoinedRow[]; hasMore: boolean } {
  const makeCursorFromEventRow = (
    row: CaseActivityJoinedRow,
  ): CaseActivityCursor => {
    return {
      occurredAt: row.occurred_at,
      recordedAt: row.recorded_at,
      id: row.id,
    };
  };
  const cursor = options.before;
  const filtered = cursor
    ? options.rows.filter((row) => {
        return (
          _compareCursors({
            left: makeCursorFromEventRow(row),
            right: cursor,
          }) < 0
        );
      })
    : [...options.rows];
  const desc = filtered.sort((left, right) => {
    return _compareCursors({
      left: makeCursorFromEventRow(right),
      right: makeCursorFromEventRow(left),
    });
  });
  const limit = Math.max(0, options.limit);
  return { hasMore: desc.length > limit, rows: desc.slice(0, limit).reverse() };
}

function _createPageReader<TEntry>(options: {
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

/** Projects local activity rows and observes case changes for the test feed. */
export const CaseProjection = {
  /** Subscribes once per host and invalidates on feed table changes. */
  observeHost: observeCaseActivityHost,

  /** Creates a paged reader using the supplied activity row mapper. */
  createPageReader: _createPageReader,
};
