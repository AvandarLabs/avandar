import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

/**
 * Why the buttons of the Locations section are blocked while offline. Shown
 * by `LocationsSectionContent` and `LocationsRepairNotice` to people who
 * could use them online.
 */
export function OfflineReason(): ReactNode {
  return (
    <Text size="sm" c="dimmed">
      <Trans>Finding locations needs an internet connection.</Trans>
    </Text>
  );
}
