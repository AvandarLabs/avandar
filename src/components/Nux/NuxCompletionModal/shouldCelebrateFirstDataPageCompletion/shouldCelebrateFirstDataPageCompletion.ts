import { nuxSelectors } from "@/components/Nux/NuxStateManager/nuxSelectors/nuxSelectors";
import type { NuxProgress } from "$/models/NuxProgress/NuxProgress";
import type { NuxEventName } from "@/components/Nux/NuxEvents/NuxEvents";
import type { NuxAppState } from "@/components/Nux/NuxStateManager/NuxAppState.types";

/**
 * Whether this outcome is the publish that finishes the first-data-page
 * tutorial. True only for a first `data_page.published` during an in-progress
 * tutorial after the earlier milestones are already done.
 */
export function shouldCelebrateFirstDataPageCompletion(
  options: Readonly<{
    completedMilestones: readonly NuxProgress.MilestoneKey[];
    eventName: NuxEventName;
    status: NuxAppState["status"];
  }>,
): boolean {
  return (
    options.status === "in_progress" &&
    options.eventName === "data_page.published" &&
    !options.completedMilestones.includes("share_data_page") &&
    nuxSelectors.areAllMilestonesComplete([
      ...options.completedMilestones,
      "share_data_page",
    ])
  );
}
