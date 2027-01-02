import { t } from "@lingui/core/macro";
import { randomId } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { isDesktopHost } from "$/platform/waitForPlatform/waitForPlatform";
import { FindLocationsModal } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsModal";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { FindLocationsInitialStep } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/** What opens Find locations for one dataset. */
export type OpenFindLocationsModalOptions = Readonly<{
  datasetId: Dataset.Id;

  /** "confirm" opens at the agreement when the saved settings allow it. */
  initialStep?: FindLocationsInitialStep;

  /** Called with the run's ID once a run has started. */
  onRunStarted?: (jobId: BackgroundJob.Id) => void;
}>;

/**
 * Opens "Find locations from addresses" for a dataset. A click outside does
 * not close it, so a half-made choice is not lost. The close button and
 * Escape still do, except while a run is being started. It closes by itself
 * once the run started.
 *
 * Does nothing in the desktop app, which cannot find locations yet.
 */
export function openFindLocationsModal(
  options: OpenFindLocationsModalOptions,
): void {
  if (isDesktopHost()) {
    return;
  }
  const modalId = randomId();
  const closing = new AbortController();
  modals.open({
    modalId,
    title: t`Find locations from addresses`,
    size: "lg",
    closeOnClickOutside: false,
    closeButtonProps: { "aria-label": t`Close` },
    // The body stays mounted while the modal fades out, so its own cleanup
    // would stop its calls too late.
    onClose: () => {
      closing.abort();
    },
    children: (
      <FindLocationsModal
        datasetId={options.datasetId}
        initialStep={options.initialStep}
        onRunStarted={options.onRunStarted}
        onClose={() => {
          modals.close(modalId);
        }}
        modalId={modalId}
        closeSignal={closing.signal}
      />
    ),
  });
}
