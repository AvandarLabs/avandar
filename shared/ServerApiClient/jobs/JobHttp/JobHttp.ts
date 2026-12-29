import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { JobHttpReadHelpers } from "$/ServerApiClient/jobs/JobHttp/JobHttpReadHelpers.ts";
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

async function _readCancelHint(
  response: Response,
): Promise<string | undefined> {
  try {
    const parsed: unknown = await response.json();
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed) &&
      "hint" in parsed &&
      typeof parsed.hint === "string"
    ) {
      return parsed.hint;
    }
    return undefined;
  } catch {
    JobHttpTransportHelpers.cancelUnusedBody(response);
    return undefined;
  }
}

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
      : JobHttpTransportHelpers.staleFailure();
  }
  if (
    status === 401 ||
    (Number.isInteger(status) && status >= 500 && status <= 599)
  ) {
    JobHttpTransportHelpers.cancelUnusedBody(response);
    return transport.isCurrent()
      ? { kind: "failure", reason: "http", status, data: null }
      : JobHttpTransportHelpers.staleFailure();
  }
  if (Number.isInteger(status) && status >= 400 && status <= 499) {
    const hint = await _readCancelHint(response);
    if (!transport.isCurrent()) {
      return JobHttpTransportHelpers.staleFailure();
    }
    return hint === "cancel_not_allowed"
      ? { kind: "failure", reason: "cancel_not_allowed", status, data: null }
      : { kind: "failure", reason: "http", status, data: null };
  }
  JobHttpTransportHelpers.cancelUnusedBody(response);
  return transport.isCurrent()
    ? JobHttpTransportHelpers.invalidFailure(
        JobHttpTransportHelpers.safeHttpStatus(status),
      )
    : JobHttpTransportHelpers.staleFailure();
}

async function _executeCancel(
  options: Readonly<{
    transport: Readonly<ValidatedJobTransport>;
    jobId: string;
  }>,
): Promise<JobReply> {
  const { transport, jobId } = options;
  const attempt = await JobHttpTransportHelpers.sendAttempt({
    transport,
    url: `${transport.baseUrl}/rest/v1/rpc/rpc_background_jobs__cancel`,
    method: "POST",
    headers: {
      ...JobHttpTransportHelpers.buildReadHeaders(transport),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_job_id: jobId }),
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
      return JobHttpTransportHelpers.staleFailure();
    }
    const status = response.status;
    if (status === 204) {
      return { kind: "accepted", status: 204, data: null };
    }
    if (JobHttpTransportHelpers.isHttpErrorStatus(status)) {
      return { kind: "failure", reason: "http", status, data: null };
    }
    return JobHttpTransportHelpers.invalidFailure(
      JobHttpTransportHelpers.safeHttpStatus(status),
    );
  } finally {
    attempt.cleanup();
  }
}

async function _send(options: Readonly<JobHttpSendOptions>): Promise<JobReply> {
  if (!options.isCurrent()) {
    return JobHttpTransportHelpers.staleFailure();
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
    return JobHttpTransportHelpers.invalidFailure(0);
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
  if (op.kind === "byId") {
    return JobHttpReadHelpers.executeById({ transport, jobId: op.jobId });
  }
  if (op.kind === "unfinished") {
    return JobHttpReadHelpers.executeUnfinished(transport);
  }
  if (op.kind === "cancel") {
    return _executeCancel({ transport, jobId: op.jobId });
  }
  return _executeWake(transport);
}

/**
 * Pure, fixed-endpoint HTTP client for the four authenticated background job
 * operations (`byId`, `unfinished`, `cancel`, `wake`). Used by desktop Bun
 * main handlers with explicit credentials, injected `fetch`, bounded timeouts,
 * and owner-fencing checks.
 */
export const JobHttp = {
  /**
   * Sends one fixed authenticated background job operation and sanitizes the
   * reply.
   */
  send: _send,
};
