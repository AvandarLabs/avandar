import { useLingui } from "@lingui/react/macro";
import { Box, Group, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  minValue: number;
  maxValue: number;
  averageValue: number;
  stdDev: number;
  minLabel: string;
  maxLabel: string;
};

function _computeBarPositions(
  options: Readonly<{
    minValue: number;
    maxValue: number;
    averageValue: number;
    stdDev: number;
  }>,
): { avgPct: number; stdLeftPct: number; stdWidthPct: number } {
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
    avgPct,
    stdLeftPct,
    stdWidthPct: Math.max(0, stdRightPct - stdLeftPct),
  };
}

/**
 * Min-to-max range bar with mean marker and stddev band for
 * `NumberColumnSummary`.
 */
export function NumberRangeBar(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { avgPct, stdLeftPct, stdWidthPct } = _computeBarPositions(props);
  const stdStyle = {
    left: `${stdLeftPct}%`,
    width: `${stdWidthPct}%`,
    borderRadius: 4,
  };
  const meanStyle = { left: `calc(${avgPct * 100}% - 1.5px)`, borderRadius: 1 };

  return (
    <Box pos="relative" h={44} px={8}>
      <Box
        pos="absolute"
        top={20}
        left={0}
        right={0}
        h={4}
        bg="neutral.1"
        style={{ borderRadius: 2 }}
      />
      {Number.isFinite(props.stdDev) && props.stdDev > 0 ? (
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
      <Group
        justify="space-between"
        gap={0}
        pos="absolute"
        left={0}
        right={0}
        top={32}
      >
        <Text size="xs" c="dimmed" ff="monospace">
          {props.minLabel}
        </Text>
        <Text size="xs" c="dimmed" ff="monospace">
          {props.maxLabel}
        </Text>
      </Group>
    </Box>
  );
}
