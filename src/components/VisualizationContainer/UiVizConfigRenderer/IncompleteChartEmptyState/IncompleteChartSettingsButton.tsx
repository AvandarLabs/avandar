import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  /** Opens the host chart settings panel. */
  onOpenVizSettings: () => void;
};

/**
 * Light settings action on the incomplete-chart empty state. Shown only when
 * the host can open chart settings, for example the Data Explorer canvas.
 */
export function IncompleteChartSettingsButton({
  onOpenVizSettings,
}: Readonly<Props>): ReactNode {
  return (
    <Button
      variant="light"
      size="xs"
      leftSection={<IconAdjustmentsHorizontal size={14} aria-hidden />}
      onClick={onOpenVizSettings}
    >
      <Trans>Open chart settings</Trans>
    </Button>
  );
}
