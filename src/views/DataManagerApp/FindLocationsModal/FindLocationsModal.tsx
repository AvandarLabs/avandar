import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { FindLocationsSession } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsSession/FindLocationsSession";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { FindLocationsInitialStep } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{
  datasetId: Dataset.Id;

  /** "confirm" opens at the agreement when the saved settings allow it. */
  initialStep?: FindLocationsInitialStep;
  onRunStarted?: (jobId: BackgroundJob.Id) => void;
  onClose: () => void;
  modalId: string;

  /** Aborts as soon as the modal closes. */
  closeSignal: AbortSignal;
}>;

/**
 * Gets the workspace the modal was opened in, and closes the modal when the
 * person moves to another one, which does not have the dataset.
 */
function useOpeningWorkspaceId(onLeave: () => void): Workspace.Id {
  const { id: currentWorkspaceId } = useCurrentWorkspace();
  const [openingWorkspaceId] = useState(currentWorkspaceId);
  const hasLeft = currentWorkspaceId !== openingWorkspaceId;
  const leave = useEffectEvent(onLeave);
  useEffect(
    function closeAfterWorkspaceChange() {
      if (hasLeft) {
        leave();
      }
    },
    [hasLeft],
  );
  return openingWorkspaceId;
}

/**
 * The body of the "Find locations from addresses" modal for one dataset.
 * Starting over after the session ended begins again with nothing chosen and
 * nothing agreed to. Open it with `openFindLocationsModal`.
 */
export function FindLocationsModal({
  onClose,
  datasetId,
  initialStep,
  onRunStarted,
  modalId,
  closeSignal,
}: Props): JSX.Element {
  const workspaceId = useOpeningWorkspaceId(onClose);
  const [attempt, setAttempt] = useState(0);
  const newestAttemptRef = useRef(attempt);
  return (
    <FindLocationsSession
      key={attempt}
      datasetId={datasetId}
      workspaceId={workspaceId}
      initialStep={initialStep}
      onRunStarted={onRunStarted}
      onClose={() => {
        // A run can turn out to have started after the person started over.
        // That no longer closes what they are choosing now.
        if (newestAttemptRef.current === attempt) {
          onClose();
        }
      }}
      onStartOver={() => {
        newestAttemptRef.current = attempt + 1;
        setAttempt(attempt + 1);
      }}
      modalId={modalId}
      closeSignal={closeSignal}
    />
  );
}
