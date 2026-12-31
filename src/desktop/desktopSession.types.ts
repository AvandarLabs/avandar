/**
 * Mutable session state shared by `DesktopResnapshot`, `DesktopPartRetry`,
 * `DesktopAccount`, `DesktopCloseReply`, and `startDesktop` to track snapshot
 * refreshes, close requests, retries, and who is signed in.
 */

import type {
  HostClosePayload,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { SessionSnapshot } from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type {
  PartRetryFailure,
  PartRetryUiState,
} from "./DesktopErrorClassification";
import type { HostReconcilerState } from "./HostEventReconciler";

/** Per-part tracking for an in-flight `host_retry` before settlement. */
export type PendingRetryAttempt = {
  startLastSeq: number;
  startPartVersion: number;
  hadOverlap: boolean;
  hadConcurrentResnapshot: boolean;
  confirmedByUnambiguousEvent: boolean;
};

/** Post-acknowledgement confirmation barrier for one settled retry. */
export type PendingRetryConfirmation = {
  startLastSeq: number;
  ackSnapshotGeneration: number;
  hadOverlap: boolean;
};

/**
 * What the person asked of the browser sign-in. `loginId` names the sign-in
 * that the window showed at that moment, if any.
 */
export type DesktopLoginRequest = Readonly<{
  kind: "start" | "cancel";
  loginId?: string;
}>;

/** A start or cancel of the browser sign-in that the host did not carry out. */
export type DesktopLoginFailure = Readonly<{
  kind: DesktopLoginRequest["kind"];
  code: PartRetryFailure["code"];
  retryable: boolean;
}>;

/** What the window knows about the person's account session. */
export type DesktopAccountState = {
  /**
   * The newest session read or event. Its `seq` orders both, and never moves
   * the counter of the host events. Undefined until the first answer.
   */
  session?: SessionSnapshot;
  /**
   * The last renewal that ended did not reach the server. This stays while the
   * next one runs.
   */
  isOffline: boolean;
  hasReadError: boolean;
  isSigningOut: boolean;
  hasSignOutError: boolean;
  /** The start or cancel of a browser sign-in that has no answer yet. */
  loginRequest?: DesktopLoginRequest;
  /** Stays until the next request, or until the browser sign-in changes. */
  loginFailure?: DesktopLoginFailure;
};

/** Slice in which `DesktopAccount` follows the account session. */
export type DesktopAccountSession = {
  disposed: boolean;
  /** The host's parts as `DesktopAccount` reads them. Never changed there. */
  reconciler?: HostReconcilerState;
  account: DesktopAccountState;
  /** The running reads of the session. They end when no read is wanted. */
  accountReads?: Promise<void>;
  isAccountReadWanted: boolean;
  renderStart?: () => void;
};

/** Mutable resnapshot slice owned by an active desktop bootstrap session. */
export type DesktopResnapshotSession = DesktopAccountSession & {
  pendingClose?: HostClosePayload;
  hasCloseReplyError: boolean;
  settledCloseIds: Set<number>;
  deferredGapClose?: HostClosePayload;
  hasDeferredGapAbout: boolean;
  attemptedRetryParts: Set<Part>;
  partRetryStates: Partial<Record<Part, PartRetryUiState>>;
  pendingRetryAttempts: Map<Part, PendingRetryAttempt>;
  pendingRetryConfirmations: Map<Part, PendingRetryConfirmation>;
  snapshotRequestGeneration: number;
  inFlightSnapshotGeneration?: number;
  isResnapshotting: boolean;
  hasPendingResnapshot: boolean;
  resnapshotInFlight?: Promise<void>;
  resnapshotRetryCount: number;
  resnapshotTimer?: ReturnType<typeof setTimeout>;
  onDeferredAbout?: () => void;
};
