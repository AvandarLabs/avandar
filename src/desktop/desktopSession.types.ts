/**
 * Mutable session state shared by `DesktopResnapshot`, `DesktopPartRetry`, and
 * `startDesktop` to track snapshot refreshes, close requests, and retries.
 */

import type {
  HostClosePayload,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "./DesktopErrorClassification";
import type { HostReconcilerState } from "./HostEventReconciler";

/** Per-part tracking for an in-flight `host_retry` before settlement. */
export type PendingRetryAttempt = {
  startLastSeq: number;
  startPartVersion: number;
  hadOverlap: boolean;
  hadConcurrentResnapshot: boolean;
  confirmedByUnambiguousEvent: boolean;
  changedTargetPart: boolean;
};

/** Post-acknowledgement confirmation barrier for one settled retry. */
export type PendingRetryConfirmation = {
  startLastSeq: number;
  ackSnapshotGeneration: number;
  hadOverlap: boolean;
};

/** Mutable resnapshot slice owned by an active desktop bootstrap session. */
export type DesktopResnapshotSession = {
  disposed: boolean;
  reconciler?: HostReconcilerState;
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
  renderStart?: () => void;
  onDeferredAbout?: () => void;
};
