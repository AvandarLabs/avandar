import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { match } from "ts-pattern";
import { publishChartName } from "@/views/DashboardApp/DashboardShareModal/PublishPlanMessages/publishPlanMessageHelpers";
import type { PublishPreviewIssue } from "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishPlan";
import type { ReactNode } from "react";

/** Per-chart details for preview issues that affect individual charts. */
export function PublishPreviewIssueDetails({
  issue,
}: Readonly<{ issue: PublishPreviewIssue }>): ReactNode {
  const { i18n, t } = useLingui();
  return match(issue)
    .with({ kind: "missing_chart_datasets" }, ({ charts: missingCharts }) => {
      return missingCharts.map(({ blockId, name }) => {
        const charts = publishChartName(name, i18n);
        return (
          <Text key={blockId} size="sm">
            {t`A dataset used by ${charts} is unavailable. Open each affected chart and choose a dataset you can access.`}
          </Text>
        );
      });
    })
    .with({ kind: "unsafe_chart_queries" }, ({ charts }) => {
      return charts.map(({ blockId, name }) => {
        const chartName = publishChartName(name, i18n);
        return (
          <Text
            key={blockId}
            size="sm"
          >{t`The query in ${chartName} can't be checked for publishing. Edit or remove that chart before publishing.`}</Text>
        );
      });
    })
    .with({ kind: "chart_data" }, { kind: "map_data" }, () => {
      return null;
    })
    .exhaustive();
}
