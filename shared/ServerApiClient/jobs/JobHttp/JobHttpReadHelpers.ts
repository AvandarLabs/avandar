import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { JobHttpTransportHelpers } from "$/ServerApiClient/jobs/JobHttp/JobHttpTransportHelpers.ts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type {
  JobPageCursor,
  ValidatedJobTransport,
} from "$/ServerApiClient/jobs/JobHttp/JobHttpTransportHelpers.ts";

type JobRow = BackgroundJob.T<"DBRead">;

type FetchPagesOptions = {
  transport: Readonly<ValidatedJobTransport>;
  pageIndex: number;
  cursor: Readonly<JobPageCursor> | undefined;
  collected: JobRow[];
  seenIds: Set<string>;
};

async function _fetchJsonPage(
  options: Readonly<{
    transport: Readonly<ValidatedJobTransport>;
    url: string;
  }>,
): Promise<{ ok: true; items: unknown[] } | { ok: false; reply: JobReply }> {
  const { transport, url } = options;
  const attempt = await JobHttpTransportHelpers.sendAttempt({
    transport,
    url,
    method: "GET",
    headers: JobHttpTransportHelpers.buildReadHeaders(transport),
  });
  if (attempt.kind === "failure") {
    return { ok: false, reply: attempt.reply };
  }
  return JobHttpTransportHelpers.readJsonArray({ transport, attempt });
}

async function _executeById(
  options: Readonly<{
    transport: Readonly<ValidatedJobTransport>;
    jobId: string;
  }>,
): Promise<JobReply> {
  const { transport, jobId } = options;
  const url = new URL(`${transport.baseUrl}/rest/v1/background_jobs`);
  url.searchParams.set("select", JobHttpTransportHelpers.JOB_SELECT_COLUMNS);
  url.searchParams.set("id", `eq.${jobId}`);
  const page = await _fetchJsonPage({ transport, url: url.toString() });
  if (!page.ok) {
    return page.reply;
  }
  if (page.items.length === 0) {
    return transport.isCurrent()
      ? { kind: "rows", rows: [] }
      : BackgroundJobFailureReplies.stale();
  }
  if (page.items.length > 1) {
    return BackgroundJobFailureReplies.invalid(200);
  }
  const row = BackgroundJobWire.sanitizeRow(page.items[0]);
  if (row === undefined || row.id.toLowerCase() !== jobId.toLowerCase()) {
    return BackgroundJobFailureReplies.invalid(200);
  }
  return transport.isCurrent()
    ? { kind: "rows", rows: [row] }
    : BackgroundJobFailureReplies.stale();
}

function _buildUnfinishedUrl(
  options: Readonly<{
    baseUrl: string;
    userId: string;
    cursor: Readonly<JobPageCursor> | undefined;
  }>,
): string {
  const { baseUrl, userId, cursor } = options;
  const url = new URL(`${baseUrl}/rest/v1/background_jobs`);
  url.searchParams.set("select", JobHttpTransportHelpers.JOB_SELECT_COLUMNS);
  url.searchParams.set("created_by", `eq.${userId}`);
  url.searchParams.set("status", "in.(queued,running)");
  url.searchParams.set("order", "created_at.asc,id.asc");
  url.searchParams.set(
    "limit",
    String(JobHttpTransportHelpers.UNFINISHED_PAGE_SIZE),
  );
  if (cursor !== undefined) {
    url.searchParams.set(
      "or",
      `(created_at.gt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.gt.${cursor.id}))`,
    );
  }
  return url.toString();
}

function _validateUnfinishedPageAndRecordIds(
  options: Readonly<{
    items: readonly unknown[];
    userId: string;
    previousCursor: Readonly<JobPageCursor> | undefined;
    seenIds: Set<string>;
  }>,
): { ok: true; rows: JobRow[]; lastCursor: JobPageCursor } | { ok: false } {
  const { items, userId, seenIds } = options;
  const expectedOwner = userId.toLowerCase();
  const rows: JobRow[] = [];
  let cursor = options.previousCursor;
  const allValid = items.every((item) => {
    const row = BackgroundJobWire.sanitizeRow(item);
    if (
      row === undefined ||
      row.created_by.toLowerCase() !== expectedOwner ||
      (row.status !== "queued" && row.status !== "running")
    ) {
      return false;
    }
    const normalizedId = row.id.toLowerCase();
    const nextCursor: JobPageCursor = { createdAt: row.created_at, id: row.id };
    if (
      seenIds.has(normalizedId) ||
      (cursor !== undefined &&
        !JobHttpTransportHelpers.isStrictlyAfterCursor({
          previousCursor: cursor,
          nextCursor,
        }))
    ) {
      return false;
    }
    seenIds.add(normalizedId);
    cursor = nextCursor;
    rows.push(row);
    return true;
  });
  return allValid && cursor !== undefined
    ? { ok: true, rows, lastCursor: cursor }
    : { ok: false };
}

async function _fetchUnfinishedPages(
  options: Readonly<FetchPagesOptions>,
): Promise<JobReply> {
  const { transport, pageIndex, cursor, collected, seenIds } = options;
  if (!transport.isCurrent()) {
    return BackgroundJobFailureReplies.stale();
  }
  if (pageIndex >= JobHttpTransportHelpers.MAX_UNFINISHED_PAGES) {
    return BackgroundJobFailureReplies.invalid(200);
  }
  const url = _buildUnfinishedUrl({
    baseUrl: transport.baseUrl,
    userId: transport.userId,
    cursor,
  });
  const page = await _fetchJsonPage({ transport, url });
  if (!page.ok) {
    return page.reply;
  }
  if (page.items.length === 0) {
    return transport.isCurrent()
      ? { kind: "rows", rows: collected }
      : BackgroundJobFailureReplies.stale();
  }
  const validated = _validateUnfinishedPageAndRecordIds({
    items: page.items,
    userId: transport.userId,
    previousCursor: cursor,
    seenIds,
  });
  if (!validated.ok) {
    return BackgroundJobFailureReplies.invalid(200);
  }
  collected.push(...validated.rows);
  return _fetchUnfinishedPages({
    transport,
    pageIndex: pageIndex + 1,
    cursor: validated.lastCursor,
    collected,
    seenIds,
  });
}

/**
 * Metadata-only PostgREST read executors (`byId` and paginated `unfinished`)
 * used exclusively by `JobHttp`.
 */
export const JobHttpReadHelpers = {
  /** Fetches a single background job by ID without creator filtering. */
  executeById: _executeById,

  /** Traverses bounded unfinished-job pages across workspaces until empty. */
  executeUnfinished: (
    transport: Readonly<ValidatedJobTransport>,
  ): Promise<JobReply> => {
    return _fetchUnfinishedPages({
      transport,
      pageIndex: 0,
      cursor: undefined,
      collected: [],
      seenIds: new Set<string>(),
    });
  },
};
