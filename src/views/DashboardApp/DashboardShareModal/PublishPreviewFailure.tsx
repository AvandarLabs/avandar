import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { getMapPublishErrorMessage, MAP_PUBLISH_INPUTS_UNAVAILABLE } from "./getMapPublishErrorMessage";
import { formatPublishNameList } from "./PublishPlanMessages/publishPlanMessageHelpers";
import type { PublishPreviewIssue } from "./usePublishPlan/usePublishPlan";
import type { ReactNode } from "react";

type Props = {
  issue: PublishPreviewIssue;
  onRetry: () => void;
};

/** Explains which publication inputs need attention and lets the author retry. */
export function PublishPreviewFailure({ issue, onRetry }: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  let message: string;
  switch (issue.kind) {
    case "map_data":
      message = getMapPublishErrorMessage(issue.error, i18n) ?? i18n._(MAP_PUBLISH_INPUTS_UNAVAILABLE);
      break;
    case "missing_chart_datasets": {
      const charts = formatPublishNameList(issue.chartNames, i18n.locale);
      message = t`A dataset used by ${charts} is unavailable. Open each affected chart and choose a dataset you can access.`;
      break;
    }
    case "chart_data":
      message = t`We couldn't load the data needed to check what this dashboard will publish.`;
      break;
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
      <Group>
        <Button variant="light" size="xs" onClick={onRetry}>
          <Trans>Try again</Trans>
        </Button>
      </Group>
    </Callout>
  );
}
