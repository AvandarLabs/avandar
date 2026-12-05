import { useLingui } from "@lingui/react/macro";
import { Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { clsx } from "clsx";
import classes from "@/components/Nux/NuxChecklistPanel/NuxChecklistMilestoneRow/NuxChecklistMilestoneRow.module.css";
import type { NuxMilestone } from "@/components/Nux/tutorials/NuxTutorial.types";
import type { ReactNode } from "react";

type Props = {
  milestone: NuxMilestone;
  isDone: boolean;
  isLocked: boolean;
  lockedTooltip?: string;
  onOpen: () => void;
};

const _TOOLTIP_EVENTS = { hover: true, focus: true, touch: false };

/** Clickable title and summary trigger for a NUX checklist milestone row. */
export function NuxChecklistMilestoneStartButton(
  props: Readonly<Props>,
): ReactNode {
  const { milestone, isDone, isLocked, lockedTooltip, onOpen } = props;
  const { i18n } = useLingui();
  const buttonClassName = clsx(
    classes.nuxChecklistMilestoneRowStart,
    isLocked && classes.nuxChecklistMilestoneRowLocked,
  );
  const button = (
    <UnstyledButton
      className={buttonClassName}
      disabled={isDone}
      aria-disabled={isLocked || isDone}
      onClick={() => {
        if (!isLocked) {
          onOpen();
        }
      }}
    >
      <Stack gap={0}>
        <Text
          size="sm"
          fw={isDone ? 400 : 600}
          td={isDone ? "line-through" : undefined}
        >
          {i18n._(milestone.title)}
        </Text>
        {isDone ? null : (
          <Text size="xs" c="dimmed">
            {i18n._(milestone.summary)}
          </Text>
        )}
      </Stack>
    </UnstyledButton>
  );

  return lockedTooltip ? (
    <Tooltip label={lockedTooltip} events={_TOOLTIP_EVENTS}>
      {button}
    </Tooltip>
  ) : (
    button
  );
}
