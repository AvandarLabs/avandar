import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { match } from "ts-pattern";
import { INCOMPLETE_LOCATION_SOURCES_MESSAGE } from "@/clients/dashboards/DashboardClient/incompleteLocationSourcesMessage";
import { IncompleteLocationSourcesError } from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import {
  MAP_PUBLISH_INPUTS_UNAVAILABLE,
  mapPublishErrorMessage,
} from "../mapPublishErrorMessage";
import { PublishPreviewIssueDetails } from "./PublishPreviewIssueDetails";
import type { PublishPreviewIssue } from "../usePublishPlan/usePublishPlan";
import type { ReactNode } from "react";

type Props = {
  issue: PublishPreviewIssue;
  onRetry: () => void;
};

/** A retry button, for the issues that loading again can clear. */
function _getRetryControl({ issue, onRetry }: Readonly<Props>): ReactNode {
  return issue.kind === "chart_data" || issue.kind === "map_data" ? (
    <Group>
      <Button variant="light" size="xs" onClick={onRetry}>
        <Trans>Try again</Trans>
      </Button>
    </Group>
  ) : null;
}

/** Explains which publication inputs need attention and offers a retry. */
export function PublishPreviewFailure({
  issue,
  onRetry,
}: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  const message = match(issue)
    .with({ kind: "map_data" }, ({ error }) => {
      if (error instanceof IncompleteLocationSourcesError) {
        return i18n._(INCOMPLETE_LOCATION_SOURCES_MESSAGE);
      }
      return (
        mapPublishErrorMessage(error, i18n) ??
        i18n._(MAP_PUBLISH_INPUTS_UNAVAILABLE)
      );
    })
    .with({ kind: "chart_data" }, () => {
      return t`We couldn't load the data needed to check what this dashboard will publish.`;
    })
    .with(
      { kind: "missing_chart_datasets" },
      { kind: "unsafe_chart_queries" },
      () => {
        return undefined;
      },
    )
    .exhaustive();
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
      {_getRetryControl({ issue, onRetry })}
    </Callout>
  );
}
