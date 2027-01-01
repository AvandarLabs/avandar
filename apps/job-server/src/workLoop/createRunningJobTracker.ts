import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { AbortRaceHelpers } from "@job-server/workLoop/AbortRaceHelpers/AbortRaceHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobStore } from "@job-server/jobStore/JobStore.types";
import type { JobServerLogger } from "@job-server/logging/JobServerLogger.types";

type JobProgress = { current: number; total: number };

/** Why the tracker asked `runClaimedJob` to abort the running handler. */
export type TrackerAbortReason = "ownership_lost" | "inactivity";

/**
 * Heartbeats, progress, inactivity tracking, serialized checkpoint saves, and
 * ownership state for one running job. Created by `createRunningJobTracker`
 * for `runClaimedJob` to pass into a handler context and inspect on settlement.
 */
export type RunningJobTracker = {
  /** Records progress and writes a heartbeat. False once stopped or lost. */
  reportProgress: (progress: Readonly<JobProgress>) => Promise<boolean>;
  /**
   * Serializes checkpoint persistence in call order and retains the latest
   * intended snapshot for shutdown release.
   */
  saveState: (state: unknown) => Promise<void>;
  /**
   * The latest intended state snapshot recorded while active, or the initial
   * state the job was claimed with.
   */
  getLatestState: () => unknown;
  /** Latches ownership loss, stops timers, and aborts the run signal. */
  markOwnershipLost: () => void;
  /** True once a heartbeat or scoped store call reported ownership loss. */
  hasLostOwnership: () => boolean;
  /** True once the handler inactivity timer expired before stop or loss. */
  didTimeOutForInactivity: () => boolean;
  /** Stops timers and waits briefly on clean exit without hanging on stalls. */
  stop: () => Promise<void>;
};

type RunningJobTrackerOptions = {
  jobStore: JobStore;
  jobId: BackgroundJob.Id;
  claimId: string;
  initialState: unknown;
  initialProgress: Readonly<JobProgress>;
  heartbeatIntervalMs: number;
  inactivityTimeoutMs: number;
  unresponsiveGraceMs: number;
  logger: JobServerLogger;
  runSignal: AbortSignal;
  onAbort: (reason: TrackerAbortReason) => void;
};

type TrackerState = {
  latestState: unknown;
  latestProgress: JobProgress;
  hasLostOwnership: boolean;
  didTimeOutForInactivity: boolean;
  isStopped: boolean;
  hasFinalizedStop: boolean;
  inFlightHeartbeat: Promise<boolean> | undefined;
  inFlightSave: Promise<void> | undefined;
  saveChain: Promise<void>;
  heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  inactivityTimer: ReturnType<typeof setTimeout> | undefined;
  trackerAbortController: AbortController;
  rpcSignal: AbortSignal;
  onRunSignalAbort: () => void;
};

type TrackerContext = {
  trackerOptions: Readonly<RunningJobTrackerOptions>;
  state: TrackerState;
};

function _isTrackerClosed(state: Readonly<TrackerState>): boolean {
  return (
    state.isStopped || state.hasLostOwnership || state.didTimeOutForInactivity
  );
}

function _isTrackerInactive(context: TrackerContext): boolean {
  return (
    _isTrackerClosed(context.state) || context.trackerOptions.runSignal.aborted
  );
}

function _stopTimers(context: TrackerContext): void {
  clearInterval(context.state.heartbeatTimer);
  context.state.heartbeatTimer = undefined;
  clearTimeout(context.state.inactivityTimer);
  context.state.inactivityTimer = undefined;
  context.trackerOptions.runSignal.removeEventListener(
    "abort",
    context.state.onRunSignalAbort,
  );
}

function _armInactivityTimer(context: TrackerContext): void {
  const { state, trackerOptions } = context;
  clearTimeout(state.inactivityTimer);
  state.inactivityTimer = undefined;
  if (_isTrackerInactive(context)) {
    return;
  }
  state.inactivityTimer = setTimeout(() => {
    state.inactivityTimer = undefined;
    if (_isTrackerInactive(context)) {
      return;
    }
    state.didTimeOutForInactivity = true;
    _stopTimers(context);
    state.trackerAbortController.abort();
    trackerOptions.onAbort("inactivity");
  }, trackerOptions.inactivityTimeoutMs);
}

async function _writeHeartbeat(
  context: TrackerContext,
): Promise<{ isStillRunning: boolean; didSucceed: boolean }> {
  const { jobStore, jobId, claimId, logger } = context.trackerOptions;
  try {
    const isStillRunning = await jobStore.heartbeat({
      jobId,
      claimId,
      progressCurrent: context.state.latestProgress.current,
      progressTotal: context.state.latestProgress.total,
      signal: context.state.rpcSignal,
    });
    return { isStillRunning, didSucceed: true };
  } catch (error) {
    if (!_isTrackerInactive(context)) {
      logger.warn(
        { jobId, ...describeErrorForLog(error) },
        "A heartbeat failed. The job keeps running.",
      );
    }
    return { isStillRunning: true, didSucceed: false };
  }
}

function _markOwnershipLost(context: TrackerContext): void {
  const { state, trackerOptions } = context;
  if (state.hasFinalizedStop || state.hasLostOwnership) {
    return;
  }
  state.hasLostOwnership = true;
  _stopTimers(context);
  state.trackerAbortController.abort();
  trackerOptions.onAbort("ownership_lost");
}

function _startHeartbeat(
  options: TrackerContext & Readonly<{ resetInactivityOnSuccess: boolean }>,
): Promise<boolean> {
  const { state } = options;
  const heartbeatPromise = _writeHeartbeat(options).then(
    ({ isStillRunning, didSucceed }) => {
      if (state.inFlightHeartbeat === heartbeatPromise) {
        state.inFlightHeartbeat = undefined;
      }
      if (state.hasFinalizedStop) {
        return false;
      }
      if (!isStillRunning) {
        _markOwnershipLost(options);
        return false;
      }
      if (
        didSucceed &&
        options.resetInactivityOnSuccess &&
        !_isTrackerInactive(options)
      ) {
        _armInactivityTimer(options);
      }
      return !state.hasLostOwnership;
    },
  );
  state.inFlightHeartbeat = heartbeatPromise;
  return heartbeatPromise;
}

async function _sendLatestHeartbeatWhenIdle(
  context: TrackerContext,
): Promise<boolean> {
  const { state } = context;
  if (_isTrackerInactive(context)) {
    return false;
  }
  if (state.inFlightHeartbeat !== undefined) {
    const waitResult = await AbortRaceHelpers.awaitOrAbort({
      promise: state.inFlightHeartbeat,
      signal: state.rpcSignal,
    });
    if (waitResult.aborted) {
      return false;
    }
    return await _sendLatestHeartbeatWhenIdle(context);
  }
  const heartbeatPromise = _startHeartbeat({
    ...context,
    resetInactivityOnSuccess: true,
  });
  const result = await AbortRaceHelpers.awaitOrAbort({
    promise: heartbeatPromise,
    signal: state.rpcSignal,
  });
  return result.aborted ? false : result.value;
}

function _reportProgress(
  options: TrackerContext & Readonly<{ progress: Readonly<JobProgress> }>,
): Promise<boolean> {
  if (_isTrackerInactive(options)) {
    return Promise.resolve(false);
  }
  options.state.latestProgress = {
    current: options.progress.current,
    total: options.progress.total,
  };
  return _sendLatestHeartbeatWhenIdle(options);
}

async function _persistStateSnapshot(
  options: TrackerContext & Readonly<{ stateSnapshot: unknown }>,
): Promise<void> {
  const { state, trackerOptions } = options;
  if (_isTrackerClosed(state)) {
    return;
  }
  if (trackerOptions.runSignal.aborted) {
    throw trackerOptions.runSignal.reason;
  }
  try {
    await trackerOptions.jobStore.saveState({
      jobId: trackerOptions.jobId,
      claimId: trackerOptions.claimId,
      state: options.stateSnapshot,
      signal: state.rpcSignal,
    });
  } catch (error) {
    if (state.hasFinalizedStop) {
      return;
    }
    if (
      trackerOptions.runSignal.aborted &&
      error instanceof Error &&
      "code" in error &&
      error.code === "aborted"
    ) {
      throw trackerOptions.runSignal.reason;
    }
    throw error;
  }
  if (!_isTrackerInactive(options)) {
    _armInactivityTimer(options);
  }
}

async function _saveState(
  options: TrackerContext & Readonly<{ nextState: unknown }>,
): Promise<void> {
  const { state } = options;
  if (_isTrackerClosed(state)) {
    return;
  }
  // Clone once at submission so caller mutations cannot alter the snapshot,
  // and retain it immediately so an ambiguous commit-then-reject on shutdown
  // releases the latest intended state rather than rolling back.
  const stateSnapshot = structuredClone(options.nextState);
  state.latestState = stateSnapshot;
  const savePromise = state.saveChain.then(() => {
    return _persistStateSnapshot({ ...options, stateSnapshot });
  });
  const settledChain = savePromise.then(
    () => {},
    () => {},
  );
  state.saveChain = settledChain;
  state.inFlightSave = settledChain;
  void settledChain.then(() => {
    if (state.inFlightSave === settledChain) {
      state.inFlightSave = undefined;
    }
  });
  await savePromise;
}

async function _stopTracker(context: TrackerContext): Promise<void> {
  const { state, trackerOptions } = context;
  state.isStopped = true;
  _stopTimers(context);
  const isAborted =
    trackerOptions.runSignal.aborted ||
    state.hasLostOwnership ||
    state.didTimeOutForInactivity;
  if (!isAborted) {
    const pendingWrites = [
      ...(state.inFlightHeartbeat === undefined
        ? []
        : [state.inFlightHeartbeat]),
      ...(state.inFlightSave === undefined ? [] : [state.inFlightSave]),
    ];
    await AbortRaceHelpers.awaitAllWithBoundedGrace({
      promises: pendingWrites,
      signal: state.rpcSignal,
      graceMs: trackerOptions.unresponsiveGraceMs,
    });
  }
  state.hasFinalizedStop = true;
  state.trackerAbortController.abort();
}

function _buildTrackerState(
  options: Readonly<RunningJobTrackerOptions>,
): TrackerState {
  const trackerAbortController = new AbortController();
  const state: TrackerState = {
    latestState: options.initialState,
    latestProgress: { ...options.initialProgress },
    hasLostOwnership: false,
    didTimeOutForInactivity: false,
    isStopped: false,
    hasFinalizedStop: false,
    inFlightHeartbeat: undefined,
    inFlightSave: undefined,
    saveChain: Promise.resolve(),
    heartbeatTimer: undefined,
    inactivityTimer: undefined,
    trackerAbortController,
    rpcSignal: AbortSignal.any([
      options.runSignal,
      trackerAbortController.signal,
    ]),
    onRunSignalAbort: () => {
      _stopTimers({ state, trackerOptions: options });
      trackerAbortController.abort();
    },
  };
  return state;
}

function _startTrackerTimers(context: TrackerContext): void {
  const { state, trackerOptions } = context;
  if (trackerOptions.runSignal.aborted) {
    state.trackerAbortController.abort();
    return;
  }
  trackerOptions.runSignal.addEventListener("abort", state.onRunSignalAbort, {
    once: true,
  });
  _armInactivityTimer(context);
  state.heartbeatTimer = setInterval(() => {
    if (_isTrackerInactive(context) || state.inFlightHeartbeat !== undefined) {
      return;
    }
    void _startHeartbeat({ ...context, resetInactivityOnSuccess: false });
  }, trackerOptions.heartbeatIntervalMs);
}

/**
 * Starts periodic heartbeats and inactivity tracking for one claimed job,
 * serializes checkpoint saves, and watches for cancellation or lost claim
 * ownership. Called by `runClaimedJob` while a handler runs.
 */
export function createRunningJobTracker(
  options: Readonly<RunningJobTrackerOptions>,
): RunningJobTracker {
  const state = _buildTrackerState(options);
  const context: TrackerContext = { trackerOptions: options, state };
  _startTrackerTimers(context);
  return {
    reportProgress: (progress) => {
      return _reportProgress({ ...context, progress });
    },
    saveState: (nextState) => {
      return _saveState({ ...context, nextState });
    },
    getLatestState: () => {
      return state.latestState;
    },
    markOwnershipLost: () => {
      _markOwnershipLost(context);
    },
    hasLostOwnership: () => {
      return state.hasLostOwnership;
    },
    didTimeOutForInactivity: () => {
      return state.didTimeOutForInactivity;
    },
    stop: () => {
      return _stopTracker(context);
    },
  };
}
