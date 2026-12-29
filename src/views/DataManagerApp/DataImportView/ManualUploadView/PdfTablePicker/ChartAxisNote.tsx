import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ChartAxisFit } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  axis: ChartAxisFit;
};

/** Summary note of the fitted value axis for a chart region. */
export function ChartAxisNote({ axis }: Props): ReactNode {
  const { t } = useLingui();
  const scaleLabel = axis.scale === "log" ? t`log` : t`linear`;
  const residual = axis.maxResidual.toFixed(1);
  return (
    <Text size="xs" c="dimmed">
      {t`Value axis ${axis.min} to ${axis.max}, ${scaleLabel}, fits ${axis.tickCount} ticks (max error ${residual} pt)`}
    </Text>
  );
}
