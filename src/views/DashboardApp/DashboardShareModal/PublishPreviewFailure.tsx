import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import {
  getMapPublishErrorMessage,
  MAP_PUBLISH_INPUTS_UNAVAILABLE,
} from "./getMapPublishErrorMessage";
import { getPublishChartName } from "./PublishPlanMessages/publishPlanMessageHelpers";
import type { PublishPreviewIssue } from "./usePublishPlan/usePublishPlan";
import type { ReactNode } from "react";

type Props = {
  issue: PublishPreviewIssue;
  onRetry: () => void;
};

function PublishPreviewIssueDetails({
  issue,
}: Readonly<{ issue: PublishPreviewIssue }>): ReactNode {
  const { i18n, t } = useLingui();
  if (issue.kind === "missing_chart_datasets") {
    return issue.charts.map(({ blockId, name }) => {
      const charts = getPublishChartName(name, i18n);
      return (
        <Text key={blockId} size="sm">
          {t`A dataset used by ${charts} is unavailable. Open each affected chart and choose a dataset you can access.`}
        </Text>
      );
    });
  }
  if (issue.kind === "unsafe_chart_queries") {
    return issue.charts.map(({ blockId, name }) => {
      const chartName = getPublishChartName(name, i18n);
      return (
        <Text
          key={blockId}
          size="sm"
        >{t`The query in ${chartName} can't be checked for publishing. Edit or remove that chart before publishing.`}</Text>
      );
    });
  }
  return null;
}

/** Explains which publication inputs need attention and offers a retry. */
export function PublishPreviewFailure({
  issue,
  onRetry,
}: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  let message: string | undefined;
  if (issue.kind === "map_data") {
    message =
      getMapPublishErrorMessage(issue.error, i18n) ??
      i18n._(MAP_PUBLISH_INPUTS_UNAVAILABLE);
  } else if (issue.kind === "chart_data") {
    message = t`We couldn't load the data needed to check what this dashboard will publish.`;
  }
  return (
    <Callout
      color="error"
      icon={<IconAlertTriangle size={20} aria-hidden />}
      title={t`This dashboard can't be published yet`}
      titleOrder={5}
      titleSize="sm"
      message={message}
      messageSize="sm"
    >
      <PublishPreviewIssueDetails issue={issue} />
      {issue.kind === "chart_data" || issue.kind === "map_data" ? (
        <Group>
          <Button variant="light" size="xs" onClick={onRetry}>
            <Trans>Try again</Trans>
          </Button>
        </Group>
      ) : null}
    </Callout>
  );
}
