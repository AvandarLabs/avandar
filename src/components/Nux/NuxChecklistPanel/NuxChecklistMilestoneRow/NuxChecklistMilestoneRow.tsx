import { useLingui } from "@lingui/react/macro";
import { Group } from "@mantine/core";
import { NuxChecklistMilestoneCheck } from "@/components/Nux/NuxChecklistPanel/NuxChecklistMilestoneRow/NuxChecklistMilestoneCheck";
import { NuxChecklistMilestoneStartButton } from "@/components/Nux/NuxChecklistPanel/NuxChecklistMilestoneRow/NuxChecklistMilestoneStartButton";
import type { NuxMilestone } from "@/components/Nux/tutorials/NuxTutorial.types";
import type { ReactNode } from "react";

type Props = {
  milestone: NuxMilestone;
  isDone: boolean;
  isLocked: boolean;
  lockedTooltip?: string;
  onOpen: () => void;
  onToggleDone: () => void;
};

/**
 * One Get started row: the circle toggles done, the rest of the row starts
 * the milestone unless it is already done or still locked.
 */
export function NuxChecklistMilestoneRow(props: Readonly<Props>): ReactNode {
  const { milestone, isDone, isLocked, lockedTooltip, onOpen, onToggleDone } =
    props;
  const { t } = useLingui();
  const checkLabel = isDone ? t`Mark not done` : t`Mark done`;

  return (
    <Group gap="sm" wrap="nowrap" align="flex-start">
      <NuxChecklistMilestoneCheck
        milestoneKey={milestone.key}
        isDone={isDone}
        label={checkLabel}
        onToggleDone={onToggleDone}
      />
      <NuxChecklistMilestoneStartButton
        milestone={milestone}
        isDone={isDone}
        isLocked={isLocked}
        lockedTooltip={lockedTooltip}
        onOpen={onOpen}
      />
    </Group>
  );
}
