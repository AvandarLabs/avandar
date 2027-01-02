import { noop } from "@avandar/utils";
import { useRef, useState } from "react";
import { Logger } from "@/utils/Logger";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { hasAgreedColumns } from "@/views/DataManagerApp/FindLocationsModal/hasAgreedColumns";
import { refreshRunningJobs } from "@/views/DataManagerApp/FindLocationsModal/RunStep/refreshRunningJobs";
import { runWithLimit } from "@/views/DataManagerApp/FindLocationsModal/RunStep/runWithLimit";
import { startLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/startLocationsRun";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  AgreedRunSummary,
  FindLocationsServices,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FindLocationsContextValue } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { RunFailure } from "@/views/DataManagerApp/FindLocationsModal/RunStep/getRunFailureFromError/getRunFailureFromError";
import type { RunStartOutcome } from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/startLocationsRun";

/**
 * Why a press of "Find locations" did not close the window. Besides what the
 * start itself reports, two reasons come from the check before it, and then
 * nothing was sent:
 *
 * - `column_removed`: the dataset no longer has an agreed address column.
 * - `columns_unread`: the dataset's columns could not be read.
 */
export type RunStartFailure =
  | RunFailure
  | { kind: "column_removed" }
  | { kind: "columns_unread" };

/** Starting a run, and how the last press went. For the "Run" page. */
export type LocationsRunStarter = {
  start: (chains: readonly GeocodeChain[]) => void;
  isStarting: boolean;
  failure: RunStartFailure | undefined;

  /**
   * True while an earlier press may have started a run that nothing shows
   * yet. `start` does nothing until `checkRunningJobs` worked.
   */
  isRunUnaccountedFor: boolean;
  checkRunningJobs: () => void;
  isCheckingRunningJobs: boolean;

  /**
   * The lookups left as the last refused start counted them, or undefined
   * when none was refused for that. Use it over the agreed summary's count,
   * which ignores the lookups set aside for other runs.
   */
  remainingLookups: number | undefined;
};

/** How far the last press got, and the agreement it was made under. */
type Progress = {
  agreementId: string;
  services: FindLocationsServices;
  activity: "starting" | "checking" | undefined;
  failure: RunStartFailure | undefined;
  remainingLookups: number | undefined;
};

/** One press. Its work ends in a failure, or undefined once a run started. */
type Press = {
  agreed: AgreedRunSummary;
  activity: "starting" | "checking";
  work: () => Promise<RunStartFailure | undefined>;
};

type StartOptions = {
  agreed: AgreedRunSummary;
  chains: readonly GeocodeChain[];
  context: FindLocationsContextValue;
};

/** A started run, and the context of the press that started it. */
type RunReport = Readonly<{ jobId: BackgroundJob.Id }> &
  Readonly<Pick<FindLocationsContextValue, "onRunStarted" | "runOwner">>;

function _isRunUnaccountedFor(failure: RunStartFailure | undefined): boolean {
  return failure?.kind === "unknown" && !failure.didRefreshRunningJobs;
}

/** Sends nothing unless every agreed column is still there. Never rejects. */
async function _checkColumnsAndStart(
  options: Readonly<StartOptions>,
): Promise<RunStartOutcome | { kind: "failed"; failure: RunStartFailure }> {
  const { agreed, chains, context } = options;
  const { expectedBinding, services } = agreed;
  try {
    const hasColumns = await runWithLimit(() => {
      return hasAgreedColumns(agreed);
    });
    if (!hasColumns) {
      return { kind: "failed", failure: { kind: "column_removed" } };
    }
  } catch {
    Logger.warn("Could not check a dataset's columns before finding locations");
    return { kind: "failed", failure: { kind: "columns_unread" } };
  }
  return startLocationsRun({
    services,
    datasetId: context.datasetId,
    workspaceId: context.workspaceId,
    userId: context.userId,
    chains,
    expectedBinding,
  });
}

/**
 * Reads the dataset again when the failure proves the pages out of date.
 * Without it, agreeing again could replace newer settings with no warning.
 */
function _refreshOutdatedPages(
  options: Readonly<{
    failure: RunStartFailure;
    services: FindLocationsServices;
  }>,
): void {
  const { failure, services } = options;
  if (
    failure.kind === "column_removed" ||
    failure.kind === "geocoding_settings_changed" ||
    failure.kind === "no_binding"
  ) {
    void services.refreshLocatedDataset().catch(noop);
  }
}

/** Reports a run, and whose it is when the pages are in a window. */
function _reportRun(report: RunReport): void {
  const { jobId, onRunStarted, runOwner } = report;
  if (runOwner === undefined) {
    onRunStarted?.(jobId);
  } else {
    onRunStarted?.(jobId, runOwner);
  }
}

/** Starts the run and closes the window, or returns why it did not. */
async function _startAndClose(
  options: Readonly<StartOptions>,
): Promise<RunStartFailure | undefined> {
  // Read before anything is awaited. The context of the press holds the
  // session of the agreement, and a later one must never be named instead.
  const { onClose, onRunStarted, runOwner } = options.context;
  const { services } = options.agreed;
  const outcome = await _checkColumnsAndStart(options);
  if (outcome.kind === "failed") {
    const { failure } = outcome;
    _refreshOutdatedPages({ failure, services });
    return failure;
  }
  // The run counts as started even if another person signed in meanwhile.
  // The window and the run's progress are then no longer this person's.
  if (services.isOwnerCurrent()) {
    _reportRun({ jobId: outcome.jobId, onRunStarted, runOwner });
    onClose();
  }
  return undefined;
}

/**
 * What the last press still means under `agreed`. A new agreement starts
 * clean, unless an earlier press of the same session may have started a run
 * that nothing shows.
 */
function _getProgressUnderAgreement(
  options: Readonly<{
    progress: Progress | undefined;
    agreed: AgreedRunSummary | undefined;
  }>,
): Progress | undefined {
  const { agreed, progress } = options;
  if (
    agreed === undefined ||
    progress === undefined ||
    progress.services !== agreed.services
  ) {
    return undefined;
  }
  if (progress.agreementId === agreed.agreementId) {
    return progress;
  }
  return _isRunUnaccountedFor(progress.failure)
    ? { ...progress, remainingLookups: undefined }
    : undefined;
}

function _endWithFailure(
  options: Readonly<{ progress: Progress; failure: RunStartFailure }>,
): Progress {
  const { failure, progress } = options;
  const newestCount =
    failure.kind === "allowance_exceeded"
      ? failure.remainingLookups
      : undefined;
  return {
    ...progress,
    activity: undefined,
    failure,
    remainingLookups: newestCount ?? progress.remainingLookups,
  };
}

/** Runs one press at a time per agreement and keeps how it went. */
function useStartProgress(agreed: AgreedRunSummary | undefined): {
  progress: Progress | undefined;
  runPress: (press: Press) => Promise<void>;
} {
  const [lastProgress, setLastProgress] = useState<Progress | undefined>(
    undefined,
  );
  // A second press can arrive before the button is drawn as loading.
  const busyAgreementIdRef = useRef<string | undefined>(undefined);
  const progress = _getProgressUnderAgreement({
    agreed,
    progress: lastProgress,
  });
  return {
    progress,
    runPress: async (press) => {
      const { agreementId, services } = press.agreed;
      if (busyAgreementIdRef.current === agreementId) {
        return;
      }
      busyAgreementIdRef.current = agreementId;
      setLastProgress({
        agreementId,
        services,
        activity: press.activity,
        failure: press.activity === "checking" ? progress?.failure : undefined,
        remainingLookups: progress?.remainingLookups,
      });
      const failure = await press.work();
      if (failure === undefined) {
        // The window is closing. The button stays busy until it is gone.
        return;
      }
      if (busyAgreementIdRef.current === agreementId) {
        busyAgreementIdRef.current = undefined;
      }
      setLastProgress((current) => {
        return current?.agreementId === agreementId
          ? _endWithFailure({ progress: current, failure })
          : current;
      });
    },
  };
}

/**
 * Starts the run a person agreed to. Once it started, reports it through
 * `onRunStarted` and closes the window. Otherwise it keeps the window open
 * and says why. Sends nothing by itself, and never twice for one press.
 *
 * Call it from the component that stays mounted while the pages change, so a
 * press that may have started a run is not forgotten by going back. Pass
 * undefined while there is no agreement. A run accepted after the window
 * closed is still reported, unless another person signed in meanwhile. The
 * report names the session it was agreed to in, which may have ended by then.
 *
 * It uses component state instead of a mutation, because the mutation cache
 * would keep the addresses after the window closes.
 */
export function useStartLocationsRun(
  agreed: AgreedRunSummary | undefined,
): LocationsRunStarter {
  const context = useFindLocationsContext();
  const { progress, runPress } = useStartProgress(agreed);
  const isRunUnaccountedFor = _isRunUnaccountedFor(progress?.failure);
  // Nothing may be sent under an agreement made in another session.
  const current = agreed?.services === context.services ? agreed : undefined;
  return {
    start: (chains) => {
      if (current !== undefined && !isRunUnaccountedFor) {
        void runPress({
          agreed: current,
          activity: "starting",
          work: () => {
            return _startAndClose({ agreed: current, chains, context });
          },
        });
      }
    },
    isStarting: progress?.activity === "starting",
    failure: progress?.failure,
    isRunUnaccountedFor,
    checkRunningJobs: () => {
      if (current !== undefined) {
        void runPress({
          agreed: current,
          activity: "checking",
          work: async () => {
            return {
              kind: "unknown",
              didRefreshRunningJobs: await refreshRunningJobs(current.services),
            };
          },
        });
      }
    },
    isCheckingRunningJobs: progress?.activity === "checking",
    remainingLookups: progress?.remainingLookups,
  };
}
