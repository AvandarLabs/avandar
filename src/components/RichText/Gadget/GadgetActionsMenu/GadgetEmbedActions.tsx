import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Menu } from "@mantine/core";
import { IconDots } from "@tabler/icons-react";
import { GadgetActionItems } from "@/components/RichText/Gadget/GadgetActionsMenu/GadgetActionItems";
import type { GadgetAction } from "@/components/RichText/Gadget/GadgetActionsMenu/useGadgetActions";
import type { ReactNode } from "react";

type Props = {
  actions: readonly GadgetAction[];
};

/** A menu button in an embedded card's header. */
export function GadgetEmbedActions({ actions }: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Menu position="bottom-end" shadow="md" withinPortal>
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="neutral"
          size="sm"
          aria-label={t`More actions`}
        >
          <IconDots size={16} aria-hidden />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <GadgetActionItems actions={actions} />
      </Menu.Dropdown>
    </Menu>
  );
}
