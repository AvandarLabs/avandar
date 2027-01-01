import { match } from "ts-pattern";
import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { getSupabaseApiKey } from "$/env/getSupabaseApiKey.ts";
import { getSupabaseApiUrl } from "$/env/getSupabaseApiUrl.ts";
import { callIpc, isIpcBridgeAvailable } from "$/platform/ipc/client.ts";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { isDesktop } from "$/platform/isDesktop.ts";
import { isNavigatorOnline } from "$/platform/isNavigatorOnline.ts";
import {
  isDesktopHost,
  waitForPlatform,
} from "$/platform/waitForPlatform/waitForPlatform.ts";
import { ServerApiSessionRefresher } from "$/ServerApiClient/ServerApiSessionRefresher.ts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type {
  BackgroundJobExecuteRequest,
  JobFailureReason,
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

function _createDefaultDeps(): JobTransportDeps {
  return {
    isOnline: isNavigatorOnline,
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

function _canOpFailWithReason(
  options: Readonly<{ op: JobOp; reason: JobFailureReason }>,
): boolean {
  const { op, reason } = options;
  if (reason === "cancel_not_allowed") {
    return op.kind === "cancel";
  }
  return reason === "session_refreshed"
    ? !BackgroundJobWire.canResendAfterRejection(op.kind)
    : true;
}

function _validateReplyForOp(
  options: Readonly<{
    op: JobOp;
    rawReply: unknown;
    expectedUserId: string;
  }>,
): JobReply {
  const { op, rawReply, expectedUserId } = options;
  const parsed = BackgroundJobWire.parseJobReply(rawReply);
  if (parsed.kind === "failure") {
    return _canOpFailWithReason({ op, reason: parsed.reason })
      ? parsed
      : BackgroundJobFailureReplies.invalid(0);
  }
  const isValid = match(op)
    .with({ kind: "wake" }, () => {
      return parsed.kind === "accepted";
    })
    .with({ kind: "cancel" }, () => {
      return parsed.kind === "rpcAccepted";
    })
    .with({ kind: "startGeocodeDataset" }, () => {
      return parsed.kind === "started" || parsed.kind === "startRefused";
    })
    .with({ kind: "byId" }, ({ jobId }) => {
      return (
        parsed.kind === "rows" &&
        parsed.rows.length <= 1 &&
        parsed.rows.every((row) => {
          return row.id.toLowerCase() === jobId.toLowerCase();
        })
      );
    })
    .with({ kind: "unfinished" }, () => {
      return (
        parsed.kind === "rows" &&
        _areUnfinishedRowsValid({ rows: parsed.rows, expectedUserId })
      );
    })
    .exhaustive();
  return isValid ? parsed : BackgroundJobFailureReplies.invalid(0);
}

/**
 * Reply validators and default runtime seams used exclusively by
 * `JobTransport`.
 */
export const JobTransportHelpers = {
  /** Creates default runtime dependencies for `JobTransport`. */
  createDefaultDeps: _createDefaultDeps,
  /** Validates reply kind, status range, and data shape against `op`. */
  validateReplyForOp: _validateReplyForOp,
};
