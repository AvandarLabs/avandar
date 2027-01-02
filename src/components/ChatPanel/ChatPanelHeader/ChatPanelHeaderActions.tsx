import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Group } from "@mantine/core";
import {
  IconLayoutSidebarRightCollapse,
  IconMessagePlus,
} from "@tabler/icons-react";
import css from "@/components/ChatPanel/ChatPanelHeader/ChatPanelHeader.module.css";
import type { ReactNode } from "react";

type Props = {
  onNewChatClick: () => void;
  onClose: () => void;
  /** Shown before the New chat and Close controls. */
  extraActions?: ReactNode;
};

/**
 * New-chat and collapse-panel icon actions in the chat panel header, after
 * any the panel adds.
 */
export function ChatPanelHeaderActions({
  onNewChatClick,
  onClose,
  extraActions,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Group gap="xxs" wrap="nowrap">
      {extraActions}
      <Tooltip label={t`New chat`}>
        <ActionIcon
          variant="subtle"
          size="md"
          color="neutral"
          onClick={onNewChatClick}
          aria-label={t`New chat`}
        >
          <IconMessagePlus size={18} aria-hidden />
        </ActionIcon>
      </Tooltip>
      <Tooltip label={t`Close panel (⌘/)`}>
        <ActionIcon
          variant="subtle"
          size="md"
          color="neutral"
          onClick={onClose}
          aria-label={t`Close chat panel`}
        >
          <IconLayoutSidebarRightCollapse
            size={18}
            aria-hidden
            className={css.chatPanelHeaderCloseIcon}
          />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
