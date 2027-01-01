import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import {
  BACKGROUND_JOB_ROW_COLUMNS,
  BackgroundJobRowHelpers,
} from "$/platform/ipc/contracts/BackgroundJobRowHelpers.ts";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

// Per-attempt HTTP deadline (longer than the edge's 10 s upstream limit).
const JOB_HTTP_TIMEOUT_MS = 15_000;
const UNFINISHED_PAGE_SIZE = 100;
const MAX_UNFINISHED_PAGES = 20;
const JOB_SELECT_COLUMNS = BACKGROUND_JOB_ROW_COLUMNS.join(",");

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)$/i;

/** Validated transport parameters shared across attempts inside `JobHttp`. */
export type ValidatedJobTransport = {
  baseUrl: string;
  userId: string;
  accessToken: string;
  supabaseAnonKey: string;
  fetchImpl: typeof fetch;
  signal?: AbortSignal;
  isCurrent: () => boolean;
};

/** Advancing `(created_at, id)` cursor for unfinished-job pagination. */
export type JobPageCursor = {
  createdAt: string;
  id: string;
};

/** Result of dispatching a single bounded HTTP attempt. */
export type JobAttemptOutcome =
  | {
      kind: "response";
      response: Response;
      cleanup: () => void;
      aborted: () => boolean;
    }
  | { kind: "failure"; reply: JobReply };

type SendAttemptOptions = {
  transport: Readonly<ValidatedJobTransport>;
  url: string;
  method: "GET" | "POST";
  headers: Readonly<Record<string, string>>;
  body?: string;
};

function _safeHttpStatus(status: number): number {
  return Number.isInteger(status) && status >= 100 && status <= 599
    ? status
    : 0;
}

function _isHttpErrorStatus(status: number): boolean {
  return Number.isInteger(status) && status >= 400 && status <= 599;
}

function _parseBaseUrl(rawUrl: string): string | undefined {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0 || trimmed.includes("?") || trimmed.includes("#")) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    const validScheme =
      parsed.protocol === "http:" || parsed.protocol === "https:";
    if (
      !validScheme ||
      parsed.username !== "" ||
      parsed.password !== "" ||
      parsed.search !== "" ||
      parsed.hash !== ""
    ) {
      return undefined;
    }
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return undefined;
  }
}

function _cancelUnusedBody(response: Response): void {
  try {
    const body = response.body;
    if (body === null || body === undefined) {
      return;
    }
    void Promise.resolve(body.cancel()).catch(() => {
      return undefined;
    });
  } catch {
    // Best-effort cleanup: ignore synchronous body getter or cancel throws.
  }
}

function _createAttemptSignal(callerSignal: AbortSignal | undefined): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const onCallerAbort = () => {
    controller.abort();
  };
  if (callerSignal?.aborted) {
    controller.abort();
  } else {
    callerSignal?.addEventListener("abort", onCallerAbort, { once: true });
  }
  const timerId = setTimeout(() => {
    controller.abort();
  }, JOB_HTTP_TIMEOUT_MS);
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timerId);
      callerSignal?.removeEventListener("abort", onCallerAbort);
    },
  };
}

async function _sendAttempt(
  options: Readonly<SendAttemptOptions>,
): Promise<JobAttemptOutcome> {
  const { transport, url, method, headers, body } = options;
  if (!transport.isCurrent()) {
    return { kind: "failure", reply: BackgroundJobFailureReplies.stale() };
  }
  if (transport.signal?.aborted) {
    return { kind: "failure", reply: BackgroundJobFailureReplies.network() };
  }
  const attempt = _createAttemptSignal(transport.signal);
  try {
    const response = await transport.fetchImpl(url, {
      method,
      headers,
      body,
      credentials: "omit",
      redirect: "manual",
      cache: "no-store",
      signal: attempt.signal,
    });
    if (!transport.isCurrent()) {
      _cancelUnusedBody(response);
      attempt.cleanup();
      return { kind: "failure", reply: BackgroundJobFailureReplies.stale() };
    }
    return {
      kind: "response",
      response,
      cleanup: attempt.cleanup,
      aborted: () => {
        return attempt.signal.aborted;
      },
    };
  } catch {
    attempt.cleanup();
    return {
      kind: "failure",
      reply: transport.isCurrent()
        ? BackgroundJobFailureReplies.network()
        : BackgroundJobFailureReplies.stale(),
    };
  }
}

function _normalizeIsoOffset(offset: string): string {
  if (offset === "z" || offset === "Z") {
    return "Z";
  }
  if (offset.length === 3) {
    return `${offset}:00`;
  }
  if (offset.length === 5 && !offset.includes(":")) {
    return `${offset.slice(0, 3)}:${offset.slice(3)}`;
  }
  return offset;
}

function _parseTimestampNanos(iso: string): bigint | undefined {
  const match = ISO_TIMESTAMP_PATTERN.exec(iso);
  if (match === null) {
    return undefined;
  }
  const [, datePart, fracPart, offsetPart] = match;
  if (datePart === undefined || offsetPart === undefined) {
    return undefined;
  }
  const normalizedOffset = _normalizeIsoOffset(offsetPart);
  const baseMs = Date.parse(`${datePart.replace(" ", "T")}${normalizedOffset}`);
  if (!Number.isFinite(baseMs)) {
    return undefined;
  }
  const nanos = (fracPart ?? "").slice(0, 9).padEnd(9, "0");
  return BigInt(baseMs) * 1_000_000n + BigInt(nanos);
}

function _isStrictlyAfterCursor(
  options: Readonly<{
    previousCursor: Readonly<JobPageCursor>;
    nextCursor: Readonly<JobPageCursor>;
  }>,
): boolean {
  const { previousCursor, nextCursor } = options;
  const previousCreatedAtNanos = _parseTimestampNanos(previousCursor.createdAt);
  const nextCreatedAtNanos = _parseTimestampNanos(nextCursor.createdAt);
  if (
    previousCreatedAtNanos === undefined ||
    nextCreatedAtNanos === undefined
  ) {
    return false;
  }
  if (nextCreatedAtNanos !== previousCreatedAtNanos) {
    return nextCreatedAtNanos > previousCreatedAtNanos;
  }
  return nextCursor.id.toLowerCase() > previousCursor.id.toLowerCase();
}

function _buildReadHeaders(
  transport: Readonly<ValidatedJobTransport>,
): Record<string, string> {
  return {
    apikey: transport.supabaseAnonKey,
    Authorization: `Bearer ${transport.accessToken}`,
    Accept: "application/json",
  };
}

function _sendRpcAttempt(
  options: Readonly<{
    transport: Readonly<ValidatedJobTransport>;
    rpcName: string;
    args: Readonly<Record<string, unknown>>;
  }>,
): Promise<JobAttemptOutcome> {
  const { transport, rpcName, args } = options;
  return _sendAttempt({
    transport,
    url: `${transport.baseUrl}/rest/v1/rpc/${rpcName}`,
    method: "POST",
    headers: {
      ..._buildReadHeaders(transport),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
}

async function _readErrorBody(
  response: Response,
): Promise<Record<string, unknown> | undefined> {
  try {
    const parsed: unknown = await response.json();
    return BackgroundJobRowHelpers.isPlainRecord(parsed) ? parsed : undefined;
  } catch {
    _cancelUnusedBody(response);
    return undefined;
  }
}

function _makeUnexpectedStatusReply(status: number): JobReply {
  return _isHttpErrorStatus(status)
    ? { kind: "failure", reason: "http", status, data: null }
    : BackgroundJobFailureReplies.invalid(_safeHttpStatus(status));
}

async function _readJsonArray(
  options: Readonly<{
    transport: Readonly<ValidatedJobTransport>;
    attempt: Extract<JobAttemptOutcome, { kind: "response" }>;
  }>,
): Promise<{ ok: true; items: unknown[] } | { ok: false; reply: JobReply }> {
  const { transport, attempt } = options;
  const { response } = attempt;
  try {
    const status = response.status;
    if (status !== 200) {
      _cancelUnusedBody(response);
      return { ok: false, reply: _makeUnexpectedStatusReply(status) };
    }
    const parsed: unknown = await response.json();
    if (!transport.isCurrent()) {
      return { ok: false, reply: BackgroundJobFailureReplies.stale() };
    }
    if (!Array.isArray(parsed)) {
      return { ok: false, reply: BackgroundJobFailureReplies.invalid(200) };
    }
    return { ok: true, items: parsed };
  } catch {
    _cancelUnusedBody(response);
    if (!transport.isCurrent()) {
      return { ok: false, reply: BackgroundJobFailureReplies.stale() };
    }
    return {
      ok: false,
      reply: attempt.aborted()
        ? BackgroundJobFailureReplies.network()
        : BackgroundJobFailureReplies.invalid(200),
    };
  } finally {
    attempt.cleanup();
  }
}

/**
 * Low-level HTTP transport, timeout, body cancellation, and cursor helpers
 * used exclusively by `JobHttp`, `JobHttpReadHelpers`, and
 * `JobHttpStartHelpers`.
 */
export const JobHttpTransportHelpers = {
  /** Exact metadata-only column projection for background job GETs. */
  JOB_SELECT_COLUMNS,
  /** Page size for bounded unfinished-job cursor pagination. */
  UNFINISHED_PAGE_SIZE,
  /** Maximum pages traversed before rejecting an unbounded unfinished read. */
  MAX_UNFINISHED_PAGES,
  /** Returns `status` when it is an integer HTTP code, otherwise `0`. */
  safeHttpStatus: _safeHttpStatus,
  /** Returns whether `status` is an integer 4xx/5xx HTTP error status. */
  isHttpErrorStatus: _isHttpErrorStatus,
  /** Validates and normalizes an HTTP(S) base URL without credentials. */
  parseBaseUrl: _parseBaseUrl,
  /** Best-effort cancels an unused response body without throwing. */
  cancelUnusedBody: _cancelUnusedBody,
  /** Sends one bounded, no-cookie, no-redirect, no-cache HTTP attempt. */
  sendAttempt: _sendAttempt,
  /** Sends one bounded POST to a named database function. */
  sendRpcAttempt: _sendRpcAttempt,
  /** Reads an error response's JSON object, or undefined when unreadable. */
  readErrorBody: _readErrorBody,
  /** Builds the failure reply for a status the operation does not accept. */
  makeUnexpectedStatusReply: _makeUnexpectedStatusReply,
  /**
   * Returns whether `nextCursor` strictly follows `previousCursor` in
   * `(created_at, id)`.
   */
  isStrictlyAfterCursor: _isStrictlyAfterCursor,
  /** Builds fixed JSON read headers with apikey and bearer token. */
  buildReadHeaders: _buildReadHeaders,
  /** Validates a 200 JSON array read response and cleans up the attempt. */
  readJsonArray: _readJsonArray,
};
