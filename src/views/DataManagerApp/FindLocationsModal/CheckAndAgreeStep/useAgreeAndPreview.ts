import { noop } from "@avandar/utils";
import { useRef, useState } from "react";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { Logger } from "@/utils/Logger";
import { getSaveErrorHintFromError } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/getSaveErrorHintFromError";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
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
 */
export type AgreementFailure =
  | { kind: "refused"; hint: DatasetGeocodingBinding.SaveErrorHint }
  | { kind: "unconfirmed" }
  | { kind: "notReloaded"; agreed: AgreedRunSummary }
  | { kind: "columnRemoved" };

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
  isWorking: boolean;
  agreedSummary?: RunSummary;
  failure?: AgreementFailure;
};

type Outcome =
  | { kind: "agreed"; summary: AgreedRunSummary }
  | { kind: "failed"; failure: AgreementFailure };

/** The dataset the settings are saved for, and the calls that reach it. */
type SaveTarget = {
  services: FindLocationsServices;
  datasetId: Dataset.Id;
};

type AgreementOptions = SaveTarget & {
  draft: AddressSettingsDraft;
  summary: RunSummary;
  agreementId: string;
};

/**
 * Brings the dataset up to date after the save, and checks that the person
 * can still read it and that it still has every address column.
 */
async function _reloadDataset(
  options: Readonly<SaveTarget & { agreed: AgreedRunSummary }>,
): Promise<Outcome> {
  const { agreed, datasetId, services } = options;
  try {
    await services.refreshLocatedDataset();
    const columns = await services.getDatasetColumns({ datasetId });
    const columnIds = new Set(
      columns.map((column) => {
        return column.id;
      }),
    );
    const hasEveryColumn = agreed.expectedBinding.addressColumnIds.every(
      (columnId) => {
        return columnIds.has(columnId);
      },
    );
    return hasEveryColumn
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
      summary: { ...summary, agreementId, expectedBinding },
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

/** Saves the agreed settings, then reloads the dataset. Never rejects. */
async function _saveAndReload(
  options: Readonly<AgreementOptions>,
): Promise<Outcome> {
  const { datasetId, services } = options;
  const outcome = await _saveSettings(options);
  return outcome.kind === "agreed"
    ? _reloadDataset({ services, datasetId, agreed: outcome.summary })
    : outcome;
}

/**
 * Runs one step of the agreement at a time and keeps how it went. A press
 * while a step is running does nothing.
 */
function useAgreementProgress(
  onAgreed: (summary: AgreedRunSummary) => void,
): {
  progress: Progress;
  runStep: (step: {
    agreedSummary: RunSummary;
    work: () => Promise<Outcome>;
  }) => Promise<void>;
} {
  const [progress, setProgress] = useState<Progress>({ isWorking: false });
  // A second press can arrive before the button is drawn as loading.
  const isWorkingRef = useRef(false);
  return {
    progress,
    runStep: async ({ agreedSummary, work }) => {
      if (isWorkingRef.current) {
        return;
      }
      isWorkingRef.current = true;
      setProgress({ isWorking: true, agreedSummary });
      const outcome = await work();
      isWorkingRef.current = false;
      if (outcome.kind === "agreed") {
        setProgress({ isWorking: false });
        onAgreed(outcome.summary);
        return;
      }
      const { failure } = outcome;
      setProgress({
        isWorking: false,
        failure,
        agreedSummary:
          failure.kind === "notReloaded" ? agreedSummary : undefined,
      });
    },
  };
}

/**
 * Saves the address settings when the person agrees, which records who
 * agreed and adds the dataset's three location columns, then hands over the
 * summary they agreed to with the settings exactly as saved. For the "Check
 * and agree" page.
 *
 * It uses component state instead of a mutation, because the mutation cache
 * would keep the addresses after the window closes.
 */
export function useAgreeAndPreview(
  options: Readonly<{
    draft: AddressSettingsDraft;

    /** `beginAgreement` of `useFindLocationsSteps`. */
    beginAgreement: () => string;
    onAgreed: (summary: AgreedRunSummary) => void;
  }>,
): AgreeAndPreview {
  const { beginAgreement, draft, onAgreed } = options;
  const { datasetId, services } = useFindLocationsContext();
  const { progress, runStep } = useAgreementProgress(onAgreed);
  const { failure } = progress;
  return {
    agree: (summary) => {
      void runStep({
        agreedSummary: summary,
        work: () => {
          const agreementId = beginAgreement();
          return _saveAndReload({
            services,
            datasetId,
            draft,
            summary,
            agreementId,
          });
        },
      });
    },
    retryReload: () => {
      if (failure?.kind === "notReloaded") {
        const { agreed } = failure;
        void runStep({
          agreedSummary: agreed,
          work: () => {
            return _reloadDataset({ services, datasetId, agreed });
          },
        });
      }
    },
    isWorking: progress.isWorking,
    failure,
    agreedSummary: progress.agreedSummary,
  };
}
