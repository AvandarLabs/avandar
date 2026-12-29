import { Menu } from "@mantine/core";
import type { GadgetAction } from "@/components/RichText/Gadget/GadgetActionsMenu/useGadgetActions";
import type { ReactNode } from "react";

type Props = {
  actions: readonly GadgetAction[];
};

/** Renders the list of menu items for a gadget's editor actions. */
export function GadgetActionItems({ actions }: Props): ReactNode {
  return actions.map((action) => {
    return (
      <Menu.Item
        key={action.id}
        leftSection={<action.Icon size={14} aria-hidden />}
        onClick={action.onSelect}
      >
        {action.label}
      </Menu.Item>
    );
  });
}
