import { JobWakeError } from "$/ServerApiClient";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import { Logger } from "@/utils/Logger";
import { getRunFailureFromError } from "@/views/DataManagerApp/FindLocationsModal/RunStep/getRunFailureFromError/getRunFailureFromError";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { StartGeocodeDatasetOptions } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { RunFailure } from "@/views/DataManagerApp/FindLocationsModal/RunStep/getRunFailureFromError/getRunFailureFromError";

/** What one press of "Find locations" led to. */
export type RunStartOutcome =
  | { kind: "started"; jobId: BackgroundJob.Id }
  | { kind: "failed"; failure: RunFailure };

type RunStartOptions = StartGeocodeDatasetOptions & {
  services: FindLocationsServices;
  workspaceId: Workspace.Id;
  userId: string;
};

type AcceptedRun = {
  services: FindLocationsServices;
  jobId: BackgroundJob.Id;
};

const SERVER_NOT_SET_UP_STATUS = 503;

// As long as the client allows a web start or cancel, including its session
// checks.
const WAIT_LIMIT_MS = 45_000;

/** The pending or started run of each agreement made in this tab. */
const runOutcomesByAgreement = new Map<string, Promise<RunStartOutcome>>();

/**
 * Names the agreement behind a press. Every save of the address settings gets
 * a new `updatedAt`, so agreeing again always gives a new key.
 */
function _makeAgreementKey(options: Readonly<RunStartOptions>): string {
  const { userId, datasetId, expectedBinding } = options;
  const { id, updatedAt } = expectedBinding;
  return JSON.stringify([userId, datasetId, id, updatedAt]);
}

/**
 * Waits up to 45 seconds for `operation`, then rejects and aborts its signal
 * so a request that was not sent yet is never sent late.
 */
async function _runWithLimit<Result>(
  operation: (signal: AbortSignal) => Promise<Result>,
): Promise<Result> {
  const limit = new AbortController();
  const timer = setTimeout(() => {
    limit.abort();
  }, WAIT_LIMIT_MS);
  try {
    return await runUntilAborted({
      signal: limit.signal,
      operation: () => {
        return operation(limit.signal);
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Sends the agreed run, then logs the consent for the run it started. */
async function _startAndRecordConsent(
  options: Readonly<RunStartOptions>,
): Promise<BackgroundJob.Id> {
  const { services, workspaceId, userId } = options;
  const { datasetId, chains, expectedBinding } = options;
  const jobId = await services.startRun({ datasetId, chains, expectedBinding });
  try {
    await services.recordConsent({
      workspaceId,
      userId,
      addressCount: chains.length,
    });
  } catch {
    Logger.warn("Could not log the consent to find locations");
  }
  return jobId;
}

/** Cancels the run and reports whether it now reads as cancelled. */
async function _cancelAndConfirm(
  options: Readonly<AcceptedRun>,
): Promise<boolean> {
  const { services, jobId } = options;
  try {
    await services.cancelRun({ jobId });
  } catch {
    // A lost reply can follow a cancel that worked, so read the run anyway.
  }
  try {
    return await _runWithLimit((signal) => {
      return services.isRunCancelled({ jobId, signal });
    });
  } catch {
    return false;
  }
}

async function _wakeServer(
  options: Readonly<AcceptedRun>,
): Promise<RunStartOutcome> {
  const { services, jobId } = options;
  try {
    await _runWithLimit((signal) => {
      return services.wake({ signal });
    });
  } catch (error) {
    const status = error instanceof JobWakeError ? error.status : undefined;
    Logger.warn("Could not wake the server to find locations", { status });
    if (
      status === SERVER_NOT_SET_UP_STATUS &&
      (await _cancelAndConfirm(options))
    ) {
      return { kind: "failed", failure: { kind: "not_set_up" } };
    }
  }
  return { kind: "started", jobId };
}

/** Refreshes the running jobs and reports whether that worked. */
async function _refreshRunningJobs(
  services: FindLocationsServices,
): Promise<boolean> {
  try {
    await _runWithLimit((signal) => {
      return services.refreshRunningJobs({ signal });
    });
    return true;
  } catch {
    return false;
  }
}

async function _runOnce(
  options: Readonly<RunStartOptions>,
): Promise<RunStartOutcome> {
  const { services } = options;
  try {
    // One hold covers both steps. An automatic reload between them would lose
    // the consent entry of a run the server accepted. The client limits a web
    // start to 45 seconds, and nothing after the entry holds a reload here.
    const jobId = await UploadsInProgress.track(
      _startAndRecordConsent(options),
    );
    const outcome = await _wakeServer({ services, jobId });
    if (outcome.kind === "started") {
      void _refreshRunningJobs(services);
    }
    return outcome;
  } catch (error) {
    const failure = getRunFailureFromError(error);
    if (failure.kind !== "unknown") {
      return { kind: "failed", failure };
    }
    Logger.warn("Could not confirm whether finding locations started");
    // The server may have accepted the run. Show it before the person can
    // press again.
    const didRefreshRunningJobs = await _refreshRunningJobs(services);
    return {
      kind: "failed",
      failure: { kind: "unknown", didRefreshRunningJobs },
    };
  }
}

/**
 * Starts finding a dataset's locations for the exact addresses and settings a
 * person agreed to, and reports what happened. Never rejects, and stops
 * waiting for a server that does not answer.
 *
 * Call it once per press. The start can spend the workspace's lookups, so it
 * is never repeated for one agreement while it is pending or after it
 * started: pressing again returns the same outcome. After a failed outcome a
 * new press sends again. Keep following a started run by its `jobId`, even
 * when the server could not be woken.
 */
export function startLocationsRun(
  options: Readonly<RunStartOptions>,
): Promise<RunStartOutcome> {
  const agreementKey = _makeAgreementKey(options);
  const existingOutcome = runOutcomesByAgreement.get(agreementKey);
  if (existingOutcome !== undefined) {
    return existingOutcome;
  }
  const newOutcome = _runOnce(options).then((outcome) => {
    if (outcome.kind === "failed") {
      runOutcomesByAgreement.delete(agreementKey);
    }
    return outcome;
  });
  runOutcomesByAgreement.set(agreementKey, newOutcome);
  return newOutcome;
}
