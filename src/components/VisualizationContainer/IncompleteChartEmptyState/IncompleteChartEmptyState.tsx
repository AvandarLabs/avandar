import { useLingui } from "@lingui/react/macro";
import { Box, Button } from "@mantine/core";
import { IconChartDots } from "@tabler/icons-react";
import { match } from "ts-pattern";
import { AppSlateEmptyState } from "@/components/AppSlateEmptyState/AppSlateEmptyState";
import css from "@/components/VisualizationContainer/IncompleteChartEmptyState/IncompleteChartEmptyState.module.css";
import type { BuiltInUiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { ReactNode } from "react";

type Props = {
  /** The chart type that cannot be drawn yet. */
  vizType: Exclude<BuiltInUiVizConfig["vizType"], "table">;

  /**
   * Opens the settings this chart is configured in. Leave it out where the
   * chart is shown without settings of its own, and no button is offered.
   */
  onOpenVizSettings?: () => void;
};

/** The sentence that says which columns `vizType` still needs. */
function useMissingColumnsMessage(vizType: Props["vizType"]): string {
  const { t } = useLingui();
  return match(vizType)
    .with("bar", "line", "area", () => {
      return t`Choose an X axis and at least one series to draw it.`;
    })
    .with("radar", () => {
      return t`Choose a name column and at least one series to draw it.`;
    })
    .with("pie", "funnel", () => {
      return t`Choose a name column and a value column to draw it.`;
    })
    .with("scatter", () => {
      return t`Add at least one series with an X and a Y column to draw it.`;
    })
    .with("bubble", () => {
      return t`Add at least one series with X, Y, and size columns to draw it.`;
    })
    .exhaustive();
}

/**
 * Shown in place of a built-in chart that cannot be drawn because a column it
 * needs is not chosen, or is no longer in the result. Says which columns that
 * chart type needs and, given `onOpenVizSettings`, offers a button that opens
 * the chart settings.
 */
export function IncompleteChartEmptyState({
  vizType,
  onOpenVizSettings,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const message = useMissingColumnsMessage(vizType);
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
