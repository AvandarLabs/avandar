import { Trans } from "@lingui/react/macro";
import { Group, Stack, Title } from "@mantine/core";
import css from "./ChatPanelHeader.module.css";
import { ChatPanelHeaderActions } from "./ChatPanelHeaderActions";
import type { ReactNode } from "react";

type Props = {
  /** Omitted while no chat can be started, to disable the New chat button. */
  onNewChatClick?: () => void;
  onClose: () => void;
  children?: ReactNode;
};

/**
 * Header band for Ask Avandar, its panel actions, and chat-session navigation.
 */
export function ChatPanelHeader({
  onNewChatClick,
  onClose,
  children,
}: Readonly<Props>): React.ReactNode {
  return (
    <Stack gap={0} className={css.chatPanelHeader}>
      <Group
        ps="md"
        pe="xs"
        py="xxs"
        gap="xs"
        wrap="nowrap"
        justify="space-between"
      >
        <Title order={2} size="sm" fw={500} c="neutral.9">
          <Trans>Ask Avandar</Trans>
        </Title>
        <ChatPanelHeaderActions
          onNewChatClick={onNewChatClick}
          onClose={onClose}
        />
      </Group>
      {children}
    </Stack>
  );
}
