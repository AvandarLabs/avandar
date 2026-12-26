import { ActionIcon, Tooltip } from "@mantine/core";
import { formatShortcut } from "@/views/DataPageView/page/formatShortcut";
import type { Icon } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  label: string;
  shortcut?: readonly string[];
  icon: Icon;
  isActive: boolean;
  onClick: () => void;
};

/** One button of the text toolbar. Pressing it keeps the words selected. */
export function FormatButton(props: Props): ReactNode {
  const { label, shortcut, icon: ButtonIcon, isActive, onClick } = props;
  return (
    <Tooltip label={shortcut ? `${label} ${formatShortcut(shortcut)}` : label}>
      <ActionIcon
        variant={isActive ? "light" : "subtle"}
        color="neutral"
        size={28}
        aria-label={label}
        aria-pressed={isActive}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={onClick}
      >
        <ButtonIcon size={16} aria-hidden />
      </ActionIcon>
    </Tooltip>
  );
}
