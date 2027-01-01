import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import { defineIpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type {
  GeocodeStartRefusedReply,
  StartGeocodeDatasetOp,
} from "$/platform/ipc/contracts/BackgroundJobStartHelpers.ts";
import type { JOB_FAILURE_REASONS } from "$/platform/ipc/contracts/BackgroundJobWire.ts";
import type { Session } from "$/platform/types/AuthProvider.types.ts";

export {
  isKnownBackgroundJobErrorCode,
  KNOWN_BACKGROUND_JOB_ERROR_CODES,
  UNKNOWN_BACKGROUND_JOB_ERROR_CODE,
} from "$/platform/ipc/contracts/BackgroundJobRowHelpers.ts";
export type {
  KnownBackgroundJobErrorCode,
  SafeBackgroundJobErrorCode,
} from "$/platform/ipc/contracts/BackgroundJobRowHelpers.ts";
export type {
  ExpectedGeocodeBinding,
  GeocodeStartRefusalHint,
  GeocodeStartRefusedReply,
  StartGeocodeDatasetOp,
} from "$/platform/ipc/contracts/BackgroundJobStartHelpers.ts";

/**
 * Non-secret identity of an authenticated desktop session instance.
 *
 * `userId` identifies the signed-in account and `generation` increments on
 * every sign-in attempt or sign-out so late background job requests, refresh
 * attempts, and auth rejections from a superseded session can be fenced off.
 * Consumed by main-process job auth gating and desktop job IPC contracts.
 */
export type Owner = {
  userId: string;
  generation: number;
};

/**
 * Non-secret snapshot of the desktop session state used to gate background job
 * traffic without exposing bearer tokens across IPC.
 *
 * - `signedOut`: no active desktop session is published.
 * - `transition`: a sign-in, sign-out, or unresolved session restore is in
 *   flight and credentials are hidden.
 * - `unavailable`: session inspection or recovery failed or returned a
 *   malformed envelope, so callers must suspend rather than sign out.
 * - `session`: a published session owned by `owner` in either `online` or
 *   `offline-cached` mode, with `expiresAt` as epoch milliseconds.
 */
export type DesktopSession =
  | { kind: "signedOut" }
  | { kind: "transition" }
  | { kind: "unavailable" }
  | {
      kind: "session";
      owner: Owner;
      mode: Session["mode"];
      expiresAt: number;
    };

/**
 * The fixed background job operations permitted over desktop IPC and direct
 * authenticated HTTP. `startGeocodeDataset` can spend paid lookups, so unlike
 * the others it is never resent automatically.
 */
export type JobOp =
  | { kind: "byId"; jobId: string }
  | { kind: "unfinished" }
  | { kind: "cancel"; jobId: string }
  | { kind: "wake" }
  | StartGeocodeDatasetOp;

/**
 * Sanitized failure reasons returned by background job HTTP and desktop IPC
 * operations without leaking server text, URLs, or exception messages.
 *
 * - `http`: the server answered with an HTTP 4xx or 5xx status.
 * - `network`: the request never produced a response.
 * - `session`: no usable session credentials, or the server rejected them.
 * - `session_refreshed`: the server rejected the credentials of an operation
 *   that is never resent, and refreshing them worked. The session is usable
 *   and the server did nothing, so a person may ask again.
 * - `stale`: the session scope changed while the request was in flight.
 * - `cancel_not_allowed`: the server refused to cancel the job.
 * - `invalid`: the request or reply failed validation.
 */
export type JobFailureReason = (typeof JOB_FAILURE_REASONS)[number];

/**
 * Sanitized reply union returned by `JobHttp.send` and
 * `BackgroundJobContracts.execute`.
 *
 * - `rows`: validated metadata-only `background_jobs` DB rows.
 * - `rpcAccepted`: void cancel RPC returned 2xx (says nothing about final run
 *   status).
 * - `accepted`: wake edge function returned HTTP 204.
 * - `started`: the start RPC queued a run and returned its job ID.
 * - `startRefused`: the start RPC refused with a known hint, so nothing
 *   started.
 * - `failure`: categorized failure with sanitized integer status and null data.
 */
export type JobReply =
  | { kind: "rows"; rows: Array<BackgroundJob.T<"DBRead">> }
  | { kind: "rpcAccepted"; data: null }
  | { kind: "accepted"; status: 204; data: null }
  | { kind: "started"; jobId: string }
  | GeocodeStartRefusedReply
  | {
      kind: "failure";
      reason: JobFailureReason;
      status: number;
      data: null;
    };

/**
 * Request payload for `BackgroundJobContracts.session`: either a side-effect-
 * free snapshot inspection or an explicit owner-fenced recovery refresh.
 */
export type BackgroundJobSessionRequest =
  | { kind: "inspect" }
  | { kind: "recover"; owner: Owner };

/**
 * Request payload for `BackgroundJobContracts.execute`: the caller's expected
 * session owner paired with one fixed {@link JobOp}.
 */
export type BackgroundJobExecuteRequest = {
  owner: Owner;
  op: JobOp;
};

/**
 * Desktop IPC contracts for authenticated background job session management
 * and fixed operations (`byId`, `unfinished`, `cancel`, `wake`,
 * `startGeocodeDataset`).
 */
export const BackgroundJobContracts = {
  /** Inspects or explicitly recovers the desktop background job session. */
  session: {
    ...defineIpcContract<BackgroundJobSessionRequest, DesktopSession>(
      "backgroundJobs.session",
    ),
    parseResponse: BackgroundJobWire.parseDesktopSession,
  },

  /** Runs one fixed, owner-fenced background job operation in Bun main. */
  execute: {
    ...defineIpcContract<BackgroundJobExecuteRequest, JobReply>(
      "backgroundJobs.execute",
    ),
    parseResponse: BackgroundJobWire.parseJobReply,
  },
} as const;
