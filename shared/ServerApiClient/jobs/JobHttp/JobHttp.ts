import { match } from "ts-pattern";
import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { JobHttpReadHelpers } from "$/ServerApiClient/jobs/JobHttp/JobHttpReadHelpers.ts";
import { JobHttpStartHelpers } from "$/ServerApiClient/jobs/JobHttp/JobHttpStartHelpers.ts";
import { JobHttpTransportHelpers } from "$/ServerApiClient/jobs/JobHttp/JobHttpTransportHelpers.ts";
import type {
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { ValidatedJobTransport } from "$/ServerApiClient/jobs/JobHttp/JobHttpTransportHelpers.ts";

/**
 * Input options for {@link JobHttp.send}. Supplies explicit credentials,
 * public Supabase endpoint config, injected `fetch`, abort signal, and an
 * owner-fencing `isCurrent` callback with no ambient browser or IPC state.
 */
export type JobHttpSendOptions = {
  op: JobOp;
  userId: string;
  accessToken: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  fetchImpl: typeof fetch;
  signal?: AbortSignal;
  isCurrent: () => boolean;
};

async function _classifyCancelResponse(
  options: Readonly<{
    transport: Readonly<ValidatedJobTransport>;
    response: Response;
  }>,
): Promise<JobReply> {
  const { transport, response } = options;
  const status = response.status;
  if (Number.isInteger(status) && status >= 200 && status <= 299) {
    JobHttpTransportHelpers.cancelUnusedBody(response);
    return transport.isCurrent()
      ? { kind: "rpcAccepted", data: null }
      : BackgroundJobFailureReplies.stale();
  }
  if (
    status === 401 ||
    (Number.isInteger(status) && status >= 500 && status <= 599)
  ) {
    JobHttpTransportHelpers.cancelUnusedBody(response);
    return transport.isCurrent()
      ? { kind: "failure", reason: "http", status, data: null }
      : BackgroundJobFailureReplies.stale();
  }
  if (Number.isInteger(status) && status >= 400 && status <= 499) {
    const errorBody = await JobHttpTransportHelpers.readErrorBody(response);
    if (!transport.isCurrent()) {
      return BackgroundJobFailureReplies.stale();
    }
    return errorBody?.hint === "cancel_not_allowed"
      ? { kind: "failure", reason: "cancel_not_allowed", status, data: null }
      : { kind: "failure", reason: "http", status, data: null };
  }
  JobHttpTransportHelpers.cancelUnusedBody(response);
  return transport.isCurrent()
    ? BackgroundJobFailureReplies.invalid(
        JobHttpTransportHelpers.safeHttpStatus(status),
      )
    : BackgroundJobFailureReplies.stale();
}

async function _executeCancel(
  options: Readonly<{
    transport: Readonly<ValidatedJobTransport>;
    jobId: string;
  }>,
): Promise<JobReply> {
  const { transport, jobId } = options;
  const attempt = await JobHttpTransportHelpers.sendRpcAttempt({
    transport,
    rpcName: "rpc_background_jobs__cancel",
    args: { p_job_id: jobId },
  });
  if (attempt.kind === "failure") {
    return attempt.reply;
  }
  try {
    return await _classifyCancelResponse({
      transport,
      response: attempt.response,
    });
  } finally {
    attempt.cleanup();
  }
}

async function _executeWake(
  transport: Readonly<ValidatedJobTransport>,
): Promise<JobReply> {
  const attempt = await JobHttpTransportHelpers.sendAttempt({
    transport,
    url: `${transport.baseUrl}/functions/v1/jobs/wake`,
    method: "POST",
    headers: {
      apikey: transport.supabaseAnonKey,
      Authorization: `Bearer ${transport.accessToken}`,
    },
  });
  if (attempt.kind === "failure") {
    return attempt.reply;
  }
  const { response } = attempt;
  try {
    JobHttpTransportHelpers.cancelUnusedBody(response);
    if (!transport.isCurrent()) {
      return BackgroundJobFailureReplies.stale();
    }
    const status = response.status;
    if (status === 204) {
      return { kind: "accepted", status: 204, data: null };
    }
    if (JobHttpTransportHelpers.isHttpErrorStatus(status)) {
      return { kind: "failure", reason: "http", status, data: null };
    }
    return BackgroundJobFailureReplies.invalid(
      JobHttpTransportHelpers.safeHttpStatus(status),
    );
  } finally {
    attempt.cleanup();
  }
}

async function _send(options: Readonly<JobHttpSendOptions>): Promise<JobReply> {
  if (!options.isCurrent()) {
    return BackgroundJobFailureReplies.stale();
  }
  const op = BackgroundJobWire.parseJobOp(options.op);
  const baseUrl = JobHttpTransportHelpers.parseBaseUrl(options.supabaseUrl);
  const accessToken = options.accessToken.trim();
  const supabaseAnonKey = options.supabaseAnonKey.trim();
  if (
    op === undefined ||
    baseUrl === undefined ||
    !BackgroundJobWire.isValidUuid(options.userId) ||
    accessToken.length === 0 ||
    supabaseAnonKey.length === 0
  ) {
    return BackgroundJobFailureReplies.invalid(0);
  }
  const transport: ValidatedJobTransport = {
    baseUrl,
    userId: options.userId,
    accessToken,
    supabaseAnonKey,
    fetchImpl: options.fetchImpl,
    signal: options.signal,
    isCurrent: options.isCurrent,
  };
  return match(op)
    .with({ kind: "byId" }, ({ jobId }) => {
      return JobHttpReadHelpers.executeById({ transport, jobId });
    })
    .with({ kind: "unfinished" }, () => {
      return JobHttpReadHelpers.executeUnfinished(transport);
    })
    .with({ kind: "cancel" }, ({ jobId }) => {
      return _executeCancel({ transport, jobId });
    })
    .with({ kind: "wake" }, () => {
      return _executeWake(transport);
    })
    .with({ kind: "startGeocodeDataset" }, (startOp) => {
      return JobHttpStartHelpers.executeStart({ transport, op: startOp });
    })
    .exhaustive();
}

/**
 * Pure, fixed-endpoint HTTP client for the authenticated background job
 * operations (`byId`, `unfinished`, `cancel`, `wake`, `startGeocodeDataset`).
 * Used by `BackgroundJobHandlers` in desktop Bun main and by
 * `JobTransportWebHelpers` on the web, with explicit credentials, injected
 * `fetch`, bounded timeouts, and owner-fencing checks.
 */
export const JobHttp = {
  /**
   * Sends one fixed authenticated background job operation and sanitizes the
   * reply.
   */
  send: _send,
};
