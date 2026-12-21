import { isPlainObject } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Flex, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { IconAdjustmentsHorizontal, IconChartBar } from "@tabler/icons-react";
import { match } from "ts-pattern";
import css from "@/components/VisualizationContainer/UiVizConfigRenderer/IncompleteChartEmptyState/IncompleteChartEmptyState.module.css";
import type { BuiltInUiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

type IncompleteBuiltInChartConfig = Exclude<
  BuiltInUiVizConfig,
  { vizType: "table" }
>;

type Props = Readonly<{
  /** The chart config whose required column slots are incomplete. */
  config: IncompleteBuiltInChartConfig;

  /**
   * Opens the chart settings panel so the user can pick the missing columns.
   * Omitted outside the Data Explorer, where no settings drawer exists.
   */
  onOpenVizSettings?: () => void;
}>;

function _hasText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function _hasValidKeySeries(series: unknown): boolean {
  return (
    Array.isArray(series) &&
    series.length > 0 &&
    series.every((entry) => {
      return isPlainObject(entry) && _hasText(entry.key);
    })
  );
}

function _getAxisAndSeriesGuidance(options: {
  hasAxis: boolean;
  hasSeries: boolean;
  axisKind: "xAxis" | "categoryAxis";
  i18n: I18n;
}): string {
  const { hasAxis, hasSeries, axisKind, i18n } = options;
  if (!hasAxis && !hasSeries) {
    return axisKind === "xAxis"
      ? i18n._(msg`Choose an X axis and at least one series.`)
      : i18n._(msg`Choose a category axis and at least one series.`);
  }
  if (!hasAxis) {
    return axisKind === "xAxis"
      ? i18n._(msg`Choose an X axis to draw this chart.`)
      : i18n._(msg`Choose a category axis to draw this chart.`);
  }
  return i18n._(msg`Add at least one series to draw this chart.`);
}

function _getNameAndValueGuidance(options: {
  hasName: boolean;
  hasValue: boolean;
  i18n: I18n;
}): string {
  const { hasName, hasValue, i18n } = options;
  if (!hasName && !hasValue) {
    return i18n._(msg`Choose a name column and a value column.`);
  }
  if (!hasName) {
    return i18n._(msg`Choose a name column to draw this chart.`);
  }
  return i18n._(msg`Choose a value column to draw this chart.`);
}

function _getIncompleteChartGuidance(options: {
  config: IncompleteBuiltInChartConfig;
  i18n: I18n;
}): string {
  const { config, i18n } = options;
  return match(config)
    .with(
      { vizType: "bar" },
      { vizType: "line" },
      { vizType: "area" },
      (chart) => {
        return _getAxisAndSeriesGuidance({
          hasAxis: _hasText(chart.xAxisKey),
          hasSeries: _hasValidKeySeries(chart.series),
          axisKind: "xAxis",
          i18n,
        });
      },
    )
    .with({ vizType: "radar" }, (chart) => {
      return _getAxisAndSeriesGuidance({
        hasAxis: _hasText(chart.nameKey),
        hasSeries: _hasValidKeySeries(chart.series),
        axisKind: "categoryAxis",
        i18n,
      });
    })
    .with({ vizType: "pie" }, { vizType: "funnel" }, (chart) => {
      return _getNameAndValueGuidance({
        hasName: _hasText(chart.nameKey),
        hasValue: _hasText(chart.valueKey),
        i18n,
      });
    })
    .with({ vizType: "scatter" }, () => {
      return i18n._(msg`Add at least one series with X and Y columns.`);
    })
    .with({ vizType: "bubble" }, () => {
      return i18n._(msg`Add at least one series with X, Y, and size columns.`);
    })
    .exhaustive();
}

/**
 * Flush, centered empty state shown by `UiVizConfigRenderer` when a built-in
 * chart's required column slots are incomplete. Explains which columns are
 * needed in plain language and offers a one-click settings action when the
 * host provides `onOpenVizSettings`.
 */
export function IncompleteChartEmptyState({
  config,
  onOpenVizSettings,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const guidance = _getIncompleteChartGuidance({ config, i18n });

  return (
    <Flex
      h="100%"
      w="100%"
      align="center"
      justify="center"
      p="md"
      ta="center"
      className={css.emptyState}
    >
      <Stack align="center" gap="sm" maw={360}>
        <ThemeIcon size={44} radius="xl" variant="light">
          <IconChartBar size={22} stroke={1.5} aria-hidden />
        </ThemeIcon>
        <Stack gap={4} align="center">
          <Title order={3} size="sm" fw={650} className={css.heading}>
            <Trans>Set up this chart</Trans>
          </Title>
          <Text size="sm" c="dimmed">
            {guidance}
          </Text>
        </Stack>
        {onOpenVizSettings ? (
          <Button
            variant="light"
            size="xs"
            leftSection={<IconAdjustmentsHorizontal size={14} aria-hidden />}
            onClick={onOpenVizSettings}
          >
            <Trans>Open chart settings</Trans>
          </Button>
        ) : null}
      </Stack>
    </Flex>
  );
}
