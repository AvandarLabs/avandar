import { ActionIcon, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  label: string;
  className?: string;
  onClick: () => void;
  icon: ReactNode;
};

/** One margin button in `BlockHandles`, kept out of the tab order. */
export function HandleButton({
  label,
  className,
  onClick,
  icon,
}: Props): ReactNode {
  return (
    <Tooltip label={label}>
      <ActionIcon
        variant="subtle"
        color="neutral"
        size={24}
        tabIndex={-1}
        className={className}
        aria-label={label}
        onClick={onClick}
      >
        {icon}
      </ActionIcon>
    </Tooltip>
  );
}
