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
  /** Omitted while no chat can be started, to disable the New chat button. */
  onNewChatClick?: () => void;
  onClose: () => void;
};

/** New-chat and collapse-panel icon actions in the chat panel header. */
export function ChatPanelHeaderActions({
  onNewChatClick,
  onClose,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Group gap="xxs" wrap="nowrap">
      <Tooltip label={t`New chat`}>
        <ActionIcon
          variant="subtle"
          size="md"
          color="neutral"
          disabled={!onNewChatClick}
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
