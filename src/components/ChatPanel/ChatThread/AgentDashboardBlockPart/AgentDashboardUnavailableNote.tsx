import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

/**
 * Why a card has no buttons: the signed-in user or the chat session is not
 * known, so there is nowhere to keep what the user does with the card.
 */
export function AgentDashboardUnavailableNote(): ReactNode {
  const { t } = useLingui();
  return (
    <Text size="sm" c="dimmed">
      {t`This can't be added right now. Reload the page or ask again.`}
    </Text>
  );
}
