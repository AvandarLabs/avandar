import { noop } from "@avandar/utils";
import { useRef, useState } from "react";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { useIsMounted } from "@/lib/hooks/state/useIsMounted";
import { Logger } from "@/utils/Logger";
import { getSaveErrorHintFromError } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/getSaveErrorHintFromError";
import { isChangingAddressSettings } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/isChangingAddressSettings/isChangingAddressSettings";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { hasAgreedColumns } from "@/views/DataManagerApp/FindLocationsModal/hasAgreedColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type {
  AddressSettingsDraft,
  AgreedRunSummary,
  FindLocationsServices,
  RunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/**
 * Why agreeing did not lead to the preview. No address was sent in any case.
 *
 * - `refused`: the server saved nothing, for the reason in `hint`.
 * - `unconfirmed`: no clear answer came back, so the settings may be saved.
 * - `notReloaded`: the settings are saved, but the dataset could not be read
 *   again. Only the reload may be repeated, never the save.
 * - `columnRemoved`: the settings are saved, but the reloaded dataset no
 *   longer has one of the address columns.
 * - `sessionEnded`: another session replaced the one the person agreed in, so
 *   nothing about that agreement may be shown or repeated.
 */
export type AgreementFailure =
  | { kind: "refused"; hint: DatasetGeocodingBinding.SaveErrorHint }
  | { kind: "refused"; hint: "changed" | "unread" }
  | { kind: "unconfirmed" }
  | { kind: "notReloaded"; agreed: AgreedRunSummary }
  | { kind: "columnRemoved" }
  | { kind: "sessionEnded" };

/** The agreement action and how far the last press got. */
export type AgreeAndPreview = {
  agree: (summary: RunSummary) => void;

  /** Reloads the dataset again after a `notReloaded` failure. */
  retryReload: () => void;
  isWorking: boolean;
  failure: AgreementFailure | undefined;

  /**
   * What the person agreed to, until the preview opens. Show it in place of
   * new counts, which change as soon as the saved settings are read again.
   */
  agreedSummary: RunSummary | undefined;
};

type Progress = {
  /** The services of the session the last press was made in. */
  services: FindLocationsServices;
  isWorking: boolean;
  agreedSummary?: RunSummary;
  failure?: AgreementFailure;
};

type Outcome =
  | { kind: "agreed"; summary: AgreedRunSummary }
  | { kind: "failed"; failure: AgreementFailure };

type AgreementOptions = {
  services: FindLocationsServices;
  datasetId: Dataset.Id;
  draft: AddressSettingsDraft;
  shown: AddressSettingsDraft | undefined;
  isMountedRef: ReturnType<typeof useIsMounted>;
  summary: RunSummary;
  agreementId: string;
};

/**
 * Brings the dataset up to date after the save, and checks that the person
 * can still read it and that it still has every address column.
 */
async function _reloadDataset(
  agreed: Readonly<AgreedRunSummary>,
): Promise<Outcome> {
  try {
    await agreed.services.refreshLocatedDataset();
    return (await hasAgreedColumns(agreed))
      ? { kind: "agreed", summary: agreed }
      : { kind: "failed", failure: { kind: "columnRemoved" } };
  } catch {
    Logger.warn("Could not reload a dataset after saving address settings");
    return { kind: "failed", failure: { kind: "notReloaded", agreed } };
  }
}

/** Saves the agreed settings and ties them to the agreement. Never rejects. */
async function _saveSettings(
  options: Readonly<AgreementOptions>,
): Promise<Outcome> {
  const { agreementId, datasetId, draft, services, summary } = options;
  try {
    const saved = await services.saveSettings({
      datasetId,
      addressColumnIds: draft.addressColumnIds,
      countryCode: summary.countryCode,
      language: summary.language,
    });
    const expectedBinding = createExpectedGeocodeBinding(saved);
    return {
      kind: "agreed",
      summary: { ...summary, agreementId, expectedBinding, services },
    };
  } catch (error) {
    const hint = getSaveErrorHintFromError(error);
    Logger.warn("Could not save address settings", { hint });
    // The save may have gone through, or the dataset changed since it was
    // read. Either way the pages are out of date, so read it again.
    void services.refreshLocatedDataset().catch(noop);
    return {
      kind: "failed",
      failure:
        hint === undefined
          ? { kind: "unconfirmed" }
          : { kind: "refused", hint },
    };
  }
}

/** Saves over the settings the page showed, then reloads. Never rejects. */
async function _saveAndReload(
  options: Readonly<AgreementOptions>,
): Promise<Outcome> {
  const { isMountedRef, services, shown } = options;
  const settingsRead = await services.readSavedSettings().then(
    (saved) => {
      return { saved };
    },
    () => {
      Logger.warn("Could not read the saved address settings before a save");
    },
  );
  if (settingsRead === undefined || !isMountedRef.current) {
    return { kind: "failed", failure: { kind: "refused", hint: "unread" } };
  }
  const { saved } = settingsRead;
  const isUnchanged =
    saved?.language === shown?.language &&
    (shown === undefined ||
      !isChangingAddressSettings({ draft: shown, saved }));
  if (!isUnchanged) {
    void services.refreshLocatedDataset().catch(noop);
    return { kind: "failed", failure: { kind: "refused", hint: "changed" } };
  }
  const outcome = await _saveSettings(options);
  return outcome.kind === "agreed" ? _reloadDataset(outcome.summary) : outcome;
}

/**
 * Forgets the last press for a new session. Says so when that press still
 * counted as an agreement.
 */
function _startSession(
  options: Readonly<{ ended: Progress; services: FindLocationsServices }>,
): Progress {
  const { ended, services } = options;
  return {
    services,
    isWorking: false,
    failure:
      ended.agreedSummary === undefined ? undefined : { kind: "sessionEnded" },
  };
}

/** What is left to show of a press once its step is over. */
function _finishStep(
  options: Readonly<{
    services: FindLocationsServices;
    agreedSummary: RunSummary;
    outcome: Outcome;
  }>,
): Progress {
  const { agreedSummary, outcome, services } = options;
  const failure = outcome.kind === "failed" ? outcome.failure : undefined;
  return {
    services,
    isWorking: false,
    failure,
    agreedSummary: failure?.kind === "notReloaded" ? agreedSummary : undefined,
  };
}

/** One press, and the session it was made in. */
type AgreementStep = {
  services: FindLocationsServices;
  agreedSummary: RunSummary;
  work: () => Promise<Outcome>;
};

/**
 * Runs one step of the agreement at a time and keeps how it went. A press
 * while a step is running does nothing. A new session forgets the steps of
 * the one before it, including one still running.
 */
function useAgreementProgress(onAgreed: (summary: AgreedRunSummary) => void): {
  progress: Progress;
  runStep: (step: AgreementStep) => Promise<void>;
} {
  const { services: currentServices } = useFindLocationsContext();
  const [progress, setProgress] = useState<Progress>({
    services: currentServices,
    isWorking: false,
  });
  // Changed during render, not in an effect, so the agreed addresses are never
  // drawn for the next person.
  if (progress.services !== currentServices) {
    setProgress(_startSession({ ended: progress, services: currentServices }));
  }
  // A second press can arrive before the button is drawn as loading. Holds
  // the session of the running step, so it does not block the next session.
  const workingServicesRef = useRef<FindLocationsServices | undefined>(
    undefined,
  );
  return {
    progress,
    runStep: async ({ agreedSummary, services, work }) => {
      if (workingServicesRef.current === services) {
        return;
      }
      workingServicesRef.current = services;
      setProgress({ services, isWorking: true, agreedSummary });
      const outcome = await work();
      if (workingServicesRef.current === services) {
        workingServicesRef.current = undefined;
      }
      setProgress((current) => {
        return current.services === services
          ? _finishStep({ services, agreedSummary, outcome })
          : current;
      });
      if (outcome.kind === "agreed") {
        onAgreed(outcome.summary);
      }
    },
  };
}

/** Reloads the dataset again, when that is the step that failed. */
function _retryReload(
  options: Readonly<{
    failure: AgreementFailure | undefined;
    services: FindLocationsServices;
    runStep: (step: AgreementStep) => Promise<void>;
  }>,
): void {
  const { failure, runStep, services } = options;
  if (failure?.kind === "notReloaded") {
    const { agreed } = failure;
    void runStep({
      services,
      agreedSummary: agreed,
      work: () => {
        return _reloadDataset(agreed);
      },
    });
  }
}

/**
 * Saves the address settings when the person agrees, which records who
 * agreed and adds the dataset's three location columns, then hands over the
 * summary they agreed to with the settings exactly as saved. For the "Check
 * and agree" page.
 *
 * It uses component state instead of a mutation, because the mutation cache
 * would keep the addresses after the window closes.
 *
 * @param options.beginAgreement `beginAgreement` of `useFindLocationsSteps`.
 * @param options.onAgreed `completeAgreement` of `useFindLocationsSteps`. A
 *   late save still calls it after its agreement ended, which it ignores.
 */
export function useAgreeAndPreview(
  options: Readonly<{
    draft: AddressSettingsDraft;
    beginAgreement: () => string;
    onAgreed: (summary: AgreedRunSummary) => void;
  }>,
): AgreeAndPreview {
  const { beginAgreement, draft, onAgreed } = options;
  const { datasetId, saved, services } = useFindLocationsContext();
  const isMountedRef = useIsMounted();
  const { progress, runStep } = useAgreementProgress(onAgreed);
  const { failure } = progress;
  return {
    agree: (summary) => {
      void runStep({
        services,
        agreedSummary: summary,
        work: () => {
          const agreementId = beginAgreement();
          return _saveAndReload({
            services,
            datasetId,
            draft,
            shown: saved,
            isMountedRef,
            summary,
            agreementId,
          });
        },
      });
    },
    retryReload: () => {
      _retryReload({ failure, services, runStep });
    },
    isWorking: progress.isWorking,
    failure,
    agreedSummary: progress.agreedSummary,
  };
}
