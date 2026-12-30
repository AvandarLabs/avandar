import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

/** Explains when a chart shows only its first groups. */
export function ChartCutNote({
  shown,
  total,
}: Readonly<{ shown: number; total: number }>): ReactNode {
  if (shown >= total) {
    return null;
  }
  return (
    <Text fz={13} c="dimmed">
      <Trans>
        Showing the top {shown} of {total}
      </Trans>
    </Text>
  );
}
