import { useLingui } from "@lingui/react/macro";
import { NuxChecklistMilestoneRow } from "@/components/Nux/NuxChecklistPanel/NuxChecklistMilestoneRow/NuxChecklistMilestoneRow";
import { nuxSelectors } from "@/components/Nux/NuxStateManager/nuxSelectors/nuxSelectors";
import { NuxStateManager } from "@/components/Nux/NuxStateManager/NuxStateManager";
import { FIRST_DASHBOARD_MILESTONES } from "@/components/Nux/tutorials/firstDashboard/firstDashboard";
import type { NuxProgress } from "$/models/NuxProgress/NuxProgress";
import type { NuxWorkspaceArtifacts } from "@/clients/NuxProgressClient/NuxProgressClient";
import type { NuxMilestone } from "@/components/Nux/tutorials/NuxTutorial.types";
import type { ReactNode } from "react";

type Props = {
  artifacts: NuxWorkspaceArtifacts | undefined;
  markDone: (key: NuxProgress.MilestoneKey) => void;
  onOpenMilestone: (key: NuxProgress.MilestoneKey) => void;
  unmarkDone: (key: NuxProgress.MilestoneKey) => void;
};

function _getMilestoneRowFlags({
  milestone,
  completedMilestones,
  artifacts,
}: {
  milestone: NuxMilestone;
  completedMilestones: readonly NuxProgress.MilestoneKey[];
  artifacts: NuxWorkspaceArtifacts | undefined;
}): { isDone: boolean; isLocked: boolean; shareDashboardBlocked: boolean } {
  const isDone = completedMilestones.includes(milestone.key);
  const prerequisitesMet = nuxSelectors.areMilestonePrerequisitesMet(
    milestone,
    completedMilestones,
  );
  const shareDashboardBlocked =
    milestone.key === "share_dashboard" &&
    prerequisitesMet &&
    artifacts?.hasDashboard !== true;
  return {
    isDone,
    isLocked: !isDone && (!prerequisitesMet || shareDashboardBlocked),
    shareDashboardBlocked,
  };
}

/** Milestone rows for the expanded Get started card. */
export function NuxChecklistMilestoneList(props: Readonly<Props>): ReactNode {
  const { artifacts, markDone, onOpenMilestone, unmarkDone } = props;
  const { t } = useLingui();
  const state = NuxStateManager.useState();
  const blockedCopy = t`You can't go to this step until you create a new dashboard.`;

  return (
    <>
      {FIRST_DASHBOARD_MILESTONES.map((milestone) => {
        const flags = _getMilestoneRowFlags({
          milestone,
          completedMilestones: state.completedMilestones,
          artifacts,
        });
        return (
          <NuxChecklistMilestoneRow
            key={milestone.key}
            milestone={milestone}
            isDone={flags.isDone}
            isLocked={flags.isLocked}
            lockedTooltip={
              flags.shareDashboardBlocked ? blockedCopy : undefined
            }
            onOpen={() => {
              onOpenMilestone(milestone.key);
            }}
            onToggleDone={() => {
              if (flags.isDone) {
                unmarkDone(milestone.key);
                return;
              }
              markDone(milestone.key);
            }}
          />
        );
      })}
    </>
  );
}
