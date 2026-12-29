import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { getSupabaseApiKey } from "$/env/getSupabaseApiKey.ts";
import { getSupabaseApiUrl } from "$/env/getSupabaseApiUrl.ts";
import { callIpc, isIpcBridgeAvailable } from "$/platform/ipc/client.ts";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { isDesktop } from "$/platform/isDesktop.ts";
import {
  isDesktopHost,
  waitForPlatform,
} from "$/platform/waitForPlatform/waitForPlatform.ts";
import { ServerApiSessionRefresher } from "$/ServerApiClient/ServerApiSessionRefresher.ts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type {
  BackgroundJobExecuteRequest,
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { Platform } from "$/platform/types/Platform.types.ts";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import type { JobRefreshOptions } from "$/ServerApiClient/ServerApiJobRefreshHelpers.ts";
import type { Session } from "@supabase/supabase-js";

const DESKTOP_EXECUTE_IPC_TIMEOUT_MS = 45_000;

/**
 * Injectable runtime dependencies for `JobTransport`, defaulting to the live
 * browser, Supabase, and desktop IPC boundaries in production.
 */
export type JobTransportDeps = {
  isOnline: () => boolean;
  waitForPlatform: (signal?: AbortSignal) => Promise<Platform>;
  isDesktop: () => boolean;
  isDesktopHost: () => boolean;
  isIpcBridgeAvailable: () => boolean;
  callIpcExecute: (
    request: Readonly<BackgroundJobExecuteRequest>,
    signal?: AbortSignal,
  ) => Promise<JobReply>;
  getWebSession: () => Promise<{
    data: { session: Session | null };
    error: unknown;
  }>;
  refreshForJobs: (
    ticket: Readonly<JobTicket>,
    options?: Readonly<JobRefreshOptions>,
  ) => Promise<Session | undefined>;
  getSupabaseUrl: () => string;
  getSupabaseAnonKey: () => string;
  fetchImpl: typeof fetch;
  desktopIpcTimeoutMs: number;
};

function _staleFailure(): JobReply {
  return { kind: "failure", reason: "stale", status: 0, data: null };
}

function _sessionFailure(status: 0 | 401): JobReply {
  return { kind: "failure", reason: "session", status, data: null };
}

function _networkFailure(): JobReply {
  return { kind: "failure", reason: "network", status: 0, data: null };
}

function _invalidFailure(status = 0): JobReply {
  return { kind: "failure", reason: "invalid", status, data: null };
}

function _defaultIsOnline(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  return nav?.onLine !== false;
}

function _createDefaultDeps(): JobTransportDeps {
  return {
    isOnline: _defaultIsOnline,
    waitForPlatform: (signal) => {
      return waitForPlatform(signal);
    },
    isDesktop: () => {
      return isDesktop();
    },
    isDesktopHost: () => {
      return isDesktopHost();
    },
    isIpcBridgeAvailable: () => {
      return isIpcBridgeAvailable();
    },
    callIpcExecute: (request, signal) => {
      return callIpc(BackgroundJobContracts.execute, request, signal);
    },
    getWebSession: () => {
      return AvaSupabase.db().auth.getSession();
    },
    refreshForJobs: (ticket, options) => {
      return ServerApiSessionRefresher.refreshForJobs(ticket, options);
    },
    getSupabaseUrl: () => {
      return getSupabaseApiUrl();
    },
    getSupabaseAnonKey: () => {
      return getSupabaseApiKey();
    },
    fetchImpl: (input, init) => {
      return globalThis.fetch(input, init);
    },
    desktopIpcTimeoutMs: DESKTOP_EXECUTE_IPC_TIMEOUT_MS,
  };
}

function _areUnfinishedRowsValid(options: {
  rows: ReadonlyArray<BackgroundJob.T<"DBRead">>;
  expectedUserId: string;
}): boolean {
  const expectedOwner = options.expectedUserId.toLowerCase();
  const seenIds = new Set<string>();
  return options.rows.every((row) => {
    const normalizedId = row.id.toLowerCase();
    if (
      row.created_by.toLowerCase() !== expectedOwner ||
      (row.status !== "queued" && row.status !== "running") ||
      seenIds.has(normalizedId)
    ) {
      return false;
    }
    seenIds.add(normalizedId);
    return true;
  });
}

function _validateReplyForOp(options: {
  op: JobOp;
  rawReply: unknown;
  expectedUserId: string;
}): JobReply {
  const { op, rawReply, expectedUserId } = options;
  const parsed = BackgroundJobWire.parseJobReply(rawReply);
  if (parsed.kind === "failure") {
    return parsed.reason === "cancel_not_allowed" && op.kind !== "cancel"
      ? _invalidFailure(0)
      : parsed;
  }
  if (op.kind === "wake") {
    return parsed.kind === "accepted" ? parsed : _invalidFailure(0);
  }
  if (op.kind === "cancel") {
    return parsed.kind === "rpcAccepted" ? parsed : _invalidFailure(0);
  }
  if (parsed.kind !== "rows") {
    return _invalidFailure(0);
  }
  if (
    op.kind === "byId" &&
    (parsed.rows.length > 1 ||
      parsed.rows.some((row) => {
        return row.id.toLowerCase() !== op.jobId.toLowerCase();
      }))
  ) {
    return _invalidFailure(0);
  }
  if (
    op.kind === "unfinished" &&
    !_areUnfinishedRowsValid({ rows: parsed.rows, expectedUserId })
  ) {
    return _invalidFailure(0);
  }
  return parsed;
}

/**
 * Shared failure constructors, reply validators, and default runtime seams
 * used exclusively by `JobTransport` and its platform execution helpers.
 */
export const JobTransportHelpers = {
  /** Builds a sanitized `stale` failure reply. */
  staleFailure: _staleFailure,
  /** Builds a sanitized `session` failure reply with status 0 or 401. */
  sessionFailure: _sessionFailure,
  /** Builds a sanitized `network` failure reply with status 0. */
  networkFailure: _networkFailure,
  /** Builds a sanitized `invalid` failure reply. */
  invalidFailure: _invalidFailure,
  /** Creates default runtime dependencies for `JobTransport`. */
  createDefaultDeps: _createDefaultDeps,
  /** Validates reply kind, status range, and data shape against `op`. */
  validateReplyForOp: _validateReplyForOp,
};
