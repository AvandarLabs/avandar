import { Menu } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  label: string;
  isCurrent: boolean;
  onPick: () => void;
};

/** Single selectable row inside `AssigneeMenuDropdown`. */
export function AssigneeMenuItem({
  label,
  isCurrent,
  onPick,
}: Readonly<Props>): ReactNode {
  return (
    <Menu.Item
      aria-current={isCurrent}
      rightSection={isCurrent ? <IconCheck size={14} aria-hidden /> : null}
      onClick={onPick}
    >
      {label}
    </Menu.Item>
  );
}
