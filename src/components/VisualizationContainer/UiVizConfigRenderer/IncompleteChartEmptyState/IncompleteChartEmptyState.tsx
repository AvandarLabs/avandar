import { isPlainObject } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Flex, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { IconChartBar } from "@tabler/icons-react";
import { match } from "ts-pattern";
import css from "@/components/VisualizationContainer/UiVizConfigRenderer/IncompleteChartEmptyState/IncompleteChartEmptyState.module.css";
import { IncompleteChartSettingsButton } from "@/components/VisualizationContainer/UiVizConfigRenderer/IncompleteChartEmptyState/IncompleteChartSettingsButton";
import type { BuiltInUiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

type IncompleteBuiltInChartConfig = Exclude<
  BuiltInUiVizConfig,
  { vizType: "table" }
>;

type Props = {
  /** The chart config whose required column slots are incomplete. */
  config: IncompleteBuiltInChartConfig;

  /**
   * Opens the chart settings panel so the user can pick the missing columns.
   * Omitted outside the Data Explorer, where no settings drawer exists.
   */
  onOpenVizSettings?: () => void;
};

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

function _getAxisAndSeriesGuidance(
  options: Readonly<{
    hasAxis: boolean;
    hasSeries: boolean;
    axisKind: "xAxis" | "categoryAxis";
    i18n: I18n;
  }>,
): string {
  const { hasAxis, hasSeries, axisKind, i18n } = options;
  return !hasAxis && !hasSeries
    ? axisKind === "xAxis"
      ? i18n._(msg`Choose an X axis and at least one series.`)
      : i18n._(msg`Choose a category axis and at least one series.`)
    : !hasAxis
      ? axisKind === "xAxis"
        ? i18n._(msg`Choose an X axis to draw this chart.`)
        : i18n._(msg`Choose a category axis to draw this chart.`)
      : i18n._(msg`Add at least one series to draw this chart.`);
}

function _getNameAndValueGuidance(
  options: Readonly<{
    hasName: boolean;
    hasValue: boolean;
    i18n: I18n;
  }>,
): string {
  const { hasName, hasValue, i18n } = options;
  return !hasName && !hasValue
    ? i18n._(msg`Choose a name column and a value column.`)
    : !hasName
      ? i18n._(msg`Choose a name column to draw this chart.`)
      : i18n._(msg`Choose a value column to draw this chart.`);
}

function _getIncompleteChartGuidance(
  options: Readonly<{
    config: IncompleteBuiltInChartConfig;
    i18n: I18n;
  }>,
): string {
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
}: Readonly<Props>): ReactNode {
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
      className={css.incompleteChartEmptyState}
    >
      <Stack align="center" gap="sm" maw={360}>
        <ThemeIcon size={44} radius="xl" variant="light">
          <IconChartBar size={22} stroke={1.5} aria-hidden />
        </ThemeIcon>
        <Stack gap={4} align="center">
          <Title
            order={3}
            size="sm"
            fw={650}
            className={css.incompleteChartHeading}
          >
            <Trans>Set up this chart</Trans>
          </Title>
          <Text size="sm" c="dimmed">
            {guidance}
          </Text>
        </Stack>
        {onOpenVizSettings ? (
          <IncompleteChartSettingsButton
            onOpenVizSettings={onOpenVizSettings}
          />
        ) : null}
      </Stack>
    </Flex>
  );
}
