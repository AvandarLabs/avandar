import { useLingui } from "@lingui/react/macro";
import { Loader } from "@mantine/core";
import { useMemo } from "react";
import { listAddressColumnChoices } from "@/views/DataManagerApp/FindLocationsModal/addressColumnChoices/addressColumnChoiceHelpers";
import { FindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { FindLocationsSteps } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsSteps";
import { SetupFailureCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/SetupFailureCallout";
import { useFlowSetup } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/useFlowSetup";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  FindLocationsInitialStep,
  FindLocationsServices,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;

  /** The person who agrees and starts the run. */
  userId: string;

  /** Keep the same object for as long as the flow is mounted. */
  services: FindLocationsServices;

  /** "confirm" opens at the agreement when the saved settings allow it. */
  initialStep?: FindLocationsInitialStep;
  onRunStarted?: (jobId: BackgroundJob.Id) => void;
  onClose: () => void;

  /** The modal the flow is in, which stays open while a run is starting. */
  modalId?: string;
}>;

/**
 * Finds locations for a dataset's addresses, without the modal around it:
 * reads the dataset's columns and saved settings, then shows the four pages.
 * Every call outside goes through `services`.
 */
export function FindLocationsFlow({
  datasetId,
  onClose,
  onRunStarted,
  services,
  userId,
  workspaceId,
  initialStep,
  modalId,
}: Props): JSX.Element {
  const { t } = useLingui();
  const { known, readAgain, status } = useFlowSetup({ datasetId, services });
  const choices = useMemo(() => {
    return known === undefined ? [] : listAddressColumnChoices(known);
  }, [known]);
  if (known === undefined) {
    return status === "failed" ? (
      <SetupFailureCallout onRetry={readAgain} />
    ) : (
      <Loader size="sm" aria-label={t`Loading`} />
    );
  }
  return (
    <FindLocationsContext.Provider
      value={{
        datasetId,
        workspaceId: workspaceId,
        userId,
        services,
        columns: known.columns,
        choices,
        saved: known.saved,
        setupStatus: status,
        readSetupAgain: readAgain,
        onRunStarted,
        onClose,
      }}
    >
      <FindLocationsSteps
        initialStep={initialStep ?? "setup"}
        modalId={modalId}
      />
    </FindLocationsContext.Provider>
  );
}
