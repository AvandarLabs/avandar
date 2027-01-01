import { useLingui } from "@lingui/react/macro";
import { Loader } from "@mantine/core";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";
import { FindLocationsFlow } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsFlow";
import { SessionEndedNotice } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsSession/SessionEndedNotice";
import { useWindowSession } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsSession/useWindowSession";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { FindLocationsInitialStep } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  initialStep: FindLocationsInitialStep | undefined;
  onRunStarted: ((jobId: BackgroundJob.Id) => void) | undefined;
  onClose: () => void;

  /** Mounts this component again, which begins a new session. */
  onStartOver: () => void;
  modalId: string;
  closeSignal: AbortSignal;
}>;

/**
 * The pages of Find locations for as long as the session they opened in
 * lasts, and a way to start over after that.
 */
export function FindLocationsSession({
  closeSignal,
  datasetId,
  onStartOver,
  workspaceId,
  initialStep,
  onRunStarted,
  onClose,
  modalId,
}: Props): JSX.Element {
  const { t } = useLingui();
  const session = useWindowSession({ datasetId, workspaceId, closeSignal });
  if (session.status === "ended") {
    return <SessionEndedNotice onStartOver={onStartOver} />;
  }
  if (session.status === "connecting") {
    return session.isOffline ? (
      <FindLocationsCallout
        isWarning
        title={t`Waiting for a connection`}
        message={t`Check your internet connection. This window continues by itself once you are back online.`}
      />
    ) : (
      <Loader size="sm" aria-label={t`Loading`} />
    );
  }
  return (
    <FindLocationsFlow
      datasetId={datasetId}
      workspaceId={workspaceId}
      userId={session.userId}
      services={session.services}
      initialStep={initialStep}
      onRunStarted={onRunStarted}
      onClose={onClose}
      modalId={modalId}
    />
  );
}
