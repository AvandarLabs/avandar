import { useLingui } from "@lingui/react/macro";
import { Box } from "@mantine/core";
import { NumberRangeLabels } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/columnVisuals/NumberRangeBar/NumberRangeLabels";
import { NumberRangeTrack } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/columnVisuals/NumberRangeBar/NumberRangeTrack";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  minValue: number;
  maxValue: number;
  averageValue: number;
  stdDev: number;
  minLabel: string;
  maxLabel: string;
};

type ComputeBarStylesOptions = {
  minValue: number;
  maxValue: number;
  averageValue: number;
  stdDev: number;
};

function _computeBarStyles(options: Readonly<ComputeBarStylesOptions>): {
  showStdDev: boolean;
  stdStyle: CSSProperties;
  meanStyle: CSSProperties;
} {
  const { minValue, maxValue, averageValue, stdDev } = options;
  const range = maxValue - minValue;
  const avgPct =
    range > 0
      ? Math.max(0, Math.min(1, (averageValue - minValue) / range))
      : 0.5;
  const stdLeftPct =
    range > 0
      ? Math.max(0, ((averageValue - stdDev - minValue) / range) * 100)
      : 0;
  const stdRightPct =
    range > 0
      ? Math.min(100, ((averageValue + stdDev - minValue) / range) * 100)
      : 100;
  return {
    showStdDev: Number.isFinite(stdDev) && stdDev > 0,
    stdStyle: {
      left: `${stdLeftPct}%`,
      width: `${Math.max(0, stdRightPct - stdLeftPct)}%`,
      borderRadius: 4,
    },
    meanStyle: { left: `calc(${avgPct * 100}% - 1.5px)`, borderRadius: 1 },
  };
}

/**
 * Min-to-max range bar with mean marker and stddev band for
 * `NumberColumnSummary`.
 */
export function NumberRangeBar({
  minValue,
  maxValue,
  averageValue,
  stdDev,
  minLabel,
  maxLabel,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { showStdDev, stdStyle, meanStyle } = _computeBarStyles({
    minValue,
    maxValue,
    averageValue,
    stdDev,
  });

  return (
    <Box pos="relative" h={44} px={8}>
      <NumberRangeTrack />
      {showStdDev ? (
        <Box
          pos="absolute"
          top={18}
          h={8}
          bg="primary.1"
          style={stdStyle}
          aria-label={t`One standard deviation around the mean`}
        />
      ) : null}
      <Box
        pos="absolute"
        top={14}
        h={16}
        w={3}
        bg="primary.7"
        style={meanStyle}
        aria-label={t`Mean`}
      />
      <NumberRangeLabels minLabel={minLabel} maxLabel={maxLabel} />
    </Box>
  );
}
