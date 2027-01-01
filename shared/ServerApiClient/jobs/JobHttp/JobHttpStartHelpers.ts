import { BackgroundJobFailureReplies } from "$/platform/ipc/contracts/BackgroundJobFailureReplies.ts";
import { BackgroundJobRowHelpers } from "$/platform/ipc/contracts/BackgroundJobRowHelpers.ts";
import { BackgroundJobStartHelpers } from "$/platform/ipc/contracts/BackgroundJobStartHelpers.ts";
import { JobHttpTransportHelpers } from "$/ServerApiClient/jobs/JobHttp/JobHttpTransportHelpers.ts";
import type {
  GeocodeStartRefusedReply,
  JobReply,
  StartGeocodeDatasetOp,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type {
  JobAttemptOutcome,
  ValidatedJobTransport,
} from "$/ServerApiClient/jobs/JobHttp/JobHttpTransportHelpers.ts";

type StartResponseOptions = {
  transport: Readonly<ValidatedJobTransport>;
  attempt: Extract<JobAttemptOutcome, { kind: "response" }>;
};

function _parseRemainingLookups(details: unknown): number | null {
  if (typeof details !== "string") {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(details);
    return BackgroundJobRowHelpers.isPlainRecord(parsed) &&
      BackgroundJobRowHelpers.isNonNegativeSafeInt(parsed.remaining)
      ? parsed.remaining
      : null;
  } catch {
    return null;
  }
}

async function _readRefusal(
  response: Response,
): Promise<GeocodeStartRefusedReply | undefined> {
  const errorBody = await JobHttpTransportHelpers.readErrorBody(response);
  const hint = errorBody?.hint;
  if (!BackgroundJobStartHelpers.isRefusalHint(hint)) {
    return undefined;
  }
  return {
    kind: "startRefused",
    hint,
    remaining:
      hint === "allowance_exceeded"
        ? _parseRemainingLookups(errorBody?.details)
        : null,
  };
}

async function _readStartedReply(
  attempt: StartResponseOptions["attempt"],
): Promise<JobReply> {
  const { response } = attempt;
  try {
    const jobId: unknown = await response.json();
    return BackgroundJobRowHelpers.isValidUuid(jobId)
      ? { kind: "started", jobId }
      : BackgroundJobFailureReplies.invalid(200);
  } catch {
    JobHttpTransportHelpers.cancelUnusedBody(response);
    return attempt.aborted()
      ? BackgroundJobFailureReplies.network()
      : BackgroundJobFailureReplies.invalid(200);
  }
}

async function _readStartReply(
  attempt: StartResponseOptions["attempt"],
): Promise<JobReply> {
  const { response } = attempt;
  const { status } = response;
  if (status === 200) {
    return _readStartedReply(attempt);
  }
  // Only a database refusal carries a hint. A rejected sign-in or a server
  // failure says nothing trustworthy in its body.
  if (status >= 400 && status <= 499 && status !== 401) {
    return (
      (await _readRefusal(response)) ?? {
        kind: "failure",
        reason: "http",
        status,
        data: null,
      }
    );
  }
  JobHttpTransportHelpers.cancelUnusedBody(response);
  return JobHttpTransportHelpers.makeUnexpectedStatusReply(status);
}

async function _executeStart(
  options: Readonly<{
    transport: Readonly<ValidatedJobTransport>;
    op: Readonly<StartGeocodeDatasetOp>;
  }>,
): Promise<JobReply> {
  const { transport, op } = options;
  const attempt = await JobHttpTransportHelpers.sendRpcAttempt({
    transport,
    rpcName: "rpc_background_jobs__start_geocode_dataset",
    args: {
      p_dataset_id: op.datasetId,
      p_chains: op.chains,
      p_expected_binding: op.expectedBinding,
    },
  });
  if (attempt.kind === "failure") {
    return attempt.reply;
  }
  try {
    const reply = await _readStartReply(attempt);
    return transport.isCurrent() ? reply : BackgroundJobFailureReplies.stale();
  } finally {
    attempt.cleanup();
  }
}

/**
 * Sends the request that starts finding a dataset's locations and reads its
 * accepted job ID or known refusal. Used exclusively by `JobHttp`. It makes
 * one HTTP attempt: a caller that gets any failure cannot tell whether the
 * server accepted the request, so it must not send another on its own.
 */
export const JobHttpStartHelpers = {
  /** Sends one start request and sanitizes the reply. */
  executeStart: _executeStart,
};
