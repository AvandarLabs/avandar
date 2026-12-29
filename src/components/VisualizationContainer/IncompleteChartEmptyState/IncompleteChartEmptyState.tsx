import { useLingui } from "@lingui/react/macro";
import { Box, Button } from "@mantine/core";
import { IconChartDots } from "@tabler/icons-react";
import { AppSlateEmptyState } from "@/components/AppSlateEmptyState/AppSlateEmptyState";
import css from "@/components/VisualizationContainer/IncompleteChartEmptyState/IncompleteChartEmptyState.module.css";
import type { BuiltInUiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ReactNode } from "react";

type Props = {
  /** The chart type that cannot be drawn yet. */
  vizType: Exclude<BuiltInUiVizConfig["vizType"], "table">;

  /** Failed column checks when the renderer has validated the chart. */
  issues?: ReadonlyArray<{ path: readonly PropertyKey[] }>;

  /**
   * Opens the settings this chart is configured in. Leave it out where the
   * chart is shown without settings of its own, and no button is offered.
   */
  onOpenVizSettings?: () => void;
};

/** Identifies the single setting to fix, or the chart for broader guidance. */
function _getGuidanceKey({ vizType, issues }: Readonly<Props>) {
  const field = issues?.[0]?.path[0];
  if (
    !issues ||
    !issues.every((issue) => {
      return issue.path[0] === field;
    })
  ) {
    return vizType;
  }
  if (field === "series") {
    return vizType === "scatter" || vizType === "bubble" ? vizType : field;
  }
  return field === "xAxisKey" || field === "nameKey" || field === "valueKey"
    ? field
    : vizType;
}

/**
 * Shown in place of a built-in chart that cannot be drawn because a column it
 * needs is not chosen, or is no longer in the result. Says which columns that
 * chart type needs and, given `onOpenVizSettings`, offers a button that opens
 * the chart settings.
 */
export function IncompleteChartEmptyState(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { onOpenVizSettings } = props;
  const axisAndSeries = t`Choose an X axis and at least one series to draw it.`;
  const nameAndValue = t`Choose a name column and a value column to draw it.`;
  const message = {
    xAxisKey: t`Choose an X axis to draw this chart.`,
    nameKey: t`Choose a name column to draw this chart.`,
    valueKey: t`Choose a value column to draw this chart.`,
    series: t`Add at least one series to draw this chart.`,
    bar: axisAndSeries,
    line: axisAndSeries,
    area: axisAndSeries,
    radar: t`Choose a name column and at least one series to draw it.`,
    pie: nameAndValue,
    funnel: nameAndValue,
    scatter: t`Add at least one series with an X and a Y column to draw it.`,
    bubble: t`Add at least one series with X, Y, and size columns to draw it.`,
  }[_getGuidanceKey(props)];
  return (
    <Box className={css.incompleteChartEmptyStateContainer}>
      <AppSlateEmptyState
        icon={<IconChartDots size={32} stroke={1.5} aria-hidden />}
        title={t`Finish setting up this chart`}
        message={message}
        action={
          onOpenVizSettings ? (
            <Button
              onClick={onOpenVizSettings}
            >{t`Open chart settings`}</Button>
          ) : undefined
        }
      />
    </Box>
  );
}
