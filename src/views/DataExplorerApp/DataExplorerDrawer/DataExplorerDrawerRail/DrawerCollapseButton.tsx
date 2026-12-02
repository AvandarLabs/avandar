import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { ActionIcon } from "@mantine/core";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  isCollapsed: boolean;
  regionId: string;
  onToggleCollapsed: () => void;
};

/** Collapse/expand chevron button for the Data Explorer drawer rail. */
export function DrawerCollapseButton({
  isCollapsed,
  regionId,
  onToggleCollapsed,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Tooltip label={isCollapsed ? t`Expand` : t`Collapse`} openDelay={400}>
      <ActionIcon
        variant="subtle"
        color="neutral"
        size="md"
        aria-expanded={!isCollapsed}
        aria-controls={regionId}
        aria-label={isCollapsed ? t`Expand drawer` : t`Collapse drawer`}
        onClick={onToggleCollapsed}
      >
        {isCollapsed ? (
          <IconChevronUp size={16} />
        ) : (
          <IconChevronDown size={16} />
        )}
      </ActionIcon>
    </Tooltip>
  );
}
