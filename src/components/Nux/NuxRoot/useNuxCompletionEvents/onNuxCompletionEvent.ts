import { matchLiteral } from "@avandar/utils";
import { FIRST_DATA_PAGE_PREREQUISITES } from "@/components/Nux/NuxPrerequisites/firstDataPage/firstDataPagePrerequisites/firstDataPagePrerequisites";
import { NuxPrerequisiteJudge } from "@/components/Nux/NuxPrerequisites/NuxPrerequisiteJudge/NuxPrerequisiteJudge";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { NuxEvent } from "@/components/Nux/NuxEvents/NuxEvents";
import type { NuxAppState } from "@/components/Nux/NuxStateManager/NuxAppState.types";
import type { NuxStateManager } from "@/components/Nux/NuxStateManager/NuxStateManager";

type Options = {
  dispatch: ReturnType<typeof NuxStateManager.useDispatch>;
  event: NuxEvent;
  latestState: NuxAppState;
  shareBlockedReason: string;
  workspaceId: Workspace.Id;
};

function _completePrerequisiteFromEvent(
  options: Options & {
    prerequisite: (typeof FIRST_DATA_PAGE_PREREQUISITES)[number];
  },
): void {
  const isAlreadyComplete = options.latestState.completedMilestones.includes(
    options.prerequisite.milestoneKey,
  );
  options.dispatch.completeMilestone({
    key: options.prerequisite.milestoneKey,
    datasetId:
      options.event.name === "dataset.saved"
        ? options.event.payload.datasetId
        : undefined,
    dataPageId:
      options.event.name === "data_page.created" ||
      options.event.name === "data_page.published"
        ? options.event.payload.dataPageId
        : undefined,
  });
  if (isAlreadyComplete) {
    return;
  }
  void AnalyticsClient.logEvent({
    event: "nux.milestone_completed",
    workspaceId: options.workspaceId,
    payload: { milestoneKey: options.prerequisite.milestoneKey },
  });
}

/** Applies one live NUX event to tutorial state and analytics. */
export function onNuxCompletionEvent(options: Options): void {
  if (options.latestState.status === "dismissed") {
    return;
  }
  if (options.event.name === "data_page.shareBlocked") {
    options.dispatch.setBlockedReason(
      matchLiteral(options.event.payload.reason, {
        shareable_data_page_limit: options.shareBlockedReason,
      }),
    );
    return;
  }
  if (options.event.name === "data_page.deleted") {
    options.dispatch.forgetRecentDataPageIfMatches(
      options.event.payload.dataPageId,
    );
    return;
  }
  if (options.event.name === "dataset.summaryOpened") {
    options.dispatch.closeGatedPayoffOnEvent(options.event.name);
    return;
  }
  const prerequisite = FIRST_DATA_PAGE_PREREQUISITES.find((candidate) => {
    return NuxPrerequisiteJudge.matchesLiveEvent(options.event, candidate);
  });
  if (!prerequisite) {
    return;
  }
  _completePrerequisiteFromEvent({ ...options, prerequisite });
}
