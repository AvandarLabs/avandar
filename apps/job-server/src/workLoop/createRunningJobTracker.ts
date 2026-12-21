import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import {
  awaitAllWithBoundedGrace,
  awaitOrAbort,
} from "@job-server/workLoop/abortRaceHelpers";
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
  /** True once any heartbeat answered false (cancelled or claim reclaimed). */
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

type TrackerContext = Readonly<{
  trackerOptions: Readonly<RunningJobTrackerOptions>;
  state: TrackerState;
}>;

type HeartbeatWriteOutcome = {
  isStillRunning: boolean;
  didSucceed: boolean;
};

function _isTrackerClosed(state: Readonly<TrackerState>): boolean {
  return (
    state.isStopped || state.hasLostOwnership || state.didTimeOutForInactivity
  );
}

function _isTrackerInactive(
  options: Readonly<{ state: Readonly<TrackerState>; runSignal: AbortSignal }>,
): boolean {
  return _isTrackerClosed(options.state) || options.runSignal.aborted;
}

function _stopTimers(
  options: Readonly<{ state: TrackerState; runSignal: AbortSignal }>,
): void {
  clearInterval(options.state.heartbeatTimer);
  options.state.heartbeatTimer = undefined;
  clearTimeout(options.state.inactivityTimer);
  options.state.inactivityTimer = undefined;
  options.runSignal.removeEventListener("abort", options.state.onRunSignalAbort);
}

function _armInactivityTimer(context: TrackerContext): void {
  const { state, trackerOptions } = context;
  clearTimeout(state.inactivityTimer);
  state.inactivityTimer = undefined;
  if (_isTrackerInactive({ state, runSignal: trackerOptions.runSignal })) {
    return;
  }
  state.inactivityTimer = setTimeout(() => {
    state.inactivityTimer = undefined;
    if (_isTrackerInactive({ state, runSignal: trackerOptions.runSignal })) {
      return;
    }
    state.didTimeOutForInactivity = true;
    _stopTimers({ state, runSignal: trackerOptions.runSignal });
    state.trackerAbortController.abort();
    trackerOptions.onAbort("inactivity");
  }, trackerOptions.inactivityTimeoutMs);
}

async function _writeHeartbeat(
  context: TrackerContext,
): Promise<HeartbeatWriteOutcome> {
  const { jobStore, jobId, claimId, logger, runSignal } =
    context.trackerOptions;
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
    if (!_isTrackerInactive({ state: context.state, runSignal })) {
      logger.warn(
        { jobId, ...describeErrorForLog(error) },
        "A heartbeat failed. The job keeps running.",
      );
    }
    return { isStillRunning: true, didSucceed: false };
  }
}

function _startHeartbeat(
  options: TrackerContext & Readonly<{ resetInactivityOnSuccess: boolean }>,
): Promise<boolean> {
  const { state, trackerOptions } = options;
  const heartbeatPromise = _writeHeartbeat({ trackerOptions, state }).then(
    ({ isStillRunning, didSucceed }) => {
      if (state.inFlightHeartbeat === heartbeatPromise) {
        state.inFlightHeartbeat = undefined;
      }
      if (state.hasFinalizedStop) {
        return false;
      }
      if (!isStillRunning) {
        state.hasLostOwnership = true;
        _stopTimers({ state, runSignal: trackerOptions.runSignal });
        state.trackerAbortController.abort();
        trackerOptions.onAbort("ownership_lost");
        return false;
      }
      if (
        didSucceed &&
        options.resetInactivityOnSuccess &&
        !_isTrackerInactive({ state, runSignal: trackerOptions.runSignal })
      ) {
        _armInactivityTimer({ trackerOptions, state });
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
  const { state, trackerOptions } = context;
  if (_isTrackerInactive({ state, runSignal: trackerOptions.runSignal })) {
    return false;
  }
  if (state.inFlightHeartbeat !== undefined) {
    const waitResult = await awaitOrAbort({
      promise: state.inFlightHeartbeat,
      signal: state.rpcSignal,
    });
    if (waitResult.aborted) {
      return false;
    }
    return await _sendLatestHeartbeatWhenIdle(context);
  }
  const heartbeatPromise = _startHeartbeat({
    trackerOptions,
    state,
    resetInactivityOnSuccess: true,
  });
  const result = await awaitOrAbort({
    promise: heartbeatPromise,
    signal: state.rpcSignal,
  });
  return result.aborted ? false : result.value;
}

function _reportProgress(
  options: TrackerContext & Readonly<{ progress: Readonly<JobProgress> }>,
): Promise<boolean> {
  const { state, trackerOptions } = options;
  if (_isTrackerInactive({ state, runSignal: trackerOptions.runSignal })) {
    return Promise.resolve(false);
  }
  state.latestProgress = {
    current: options.progress.current,
    total: options.progress.total,
  };
  return _sendLatestHeartbeatWhenIdle({ trackerOptions, state });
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
  if (!_isTrackerInactive({ state, runSignal: trackerOptions.runSignal })) {
    _armInactivityTimer({ trackerOptions, state });
  }
}

async function _saveState(
  options: TrackerContext & Readonly<{ nextState: unknown }>,
): Promise<void> {
  const { state, trackerOptions } = options;
  if (_isTrackerClosed(state)) {
    return;
  }
  // Clone once at submission so caller mutations cannot alter the snapshot,
  // and retain it immediately so an ambiguous commit-then-reject on shutdown
  // releases the latest intended state rather than rolling back.
  const stateSnapshot = structuredClone(options.nextState);
  state.latestState = stateSnapshot;
  const savePromise = state.saveChain.then(() => {
    return _persistStateSnapshot({ trackerOptions, state, stateSnapshot });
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
  _stopTimers({ state, runSignal: trackerOptions.runSignal });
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
    await awaitAllWithBoundedGrace({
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
      _stopTimers({ state, runSignal: options.runSignal });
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
    if (
      _isTrackerInactive({ state, runSignal: trackerOptions.runSignal }) ||
      state.inFlightHeartbeat !== undefined
    ) {
      return;
    }
    void _startHeartbeat({
      trackerOptions,
      state,
      resetInactivityOnSuccess: false,
    });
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
    saveState: async (nextState) => {
      await _saveState({ ...context, nextState });
    },
    getLatestState: () => {
      return state.latestState;
    },
    hasLostOwnership: () => {
      return state.hasLostOwnership;
    },
    didTimeOutForInactivity: () => {
      return state.didTimeOutForInactivity;
    },
    stop: async () => {
      await _stopTracker(context);
    },
  };
}
