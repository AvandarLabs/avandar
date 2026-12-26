import { useLingui } from "@lingui/react/macro";
import { List } from "@mantine/core";
import { match } from "ts-pattern";
import { IncompleteRowFilterMessage } from "./IncompleteRowFilterMessage";
import { MapShowsHeldBackDataMessage } from "./MapShowsHeldBackDataMessage";
import { MessageCallout } from "./MessageCallout";
import { MissingChartColumnsMessage } from "./MissingChartColumnsMessage";
import { MissingColumnsMessage } from "./MissingColumnsMessage";
import { NoColumnsSelectedMessage } from "./NoColumnsSelectedMessage";
import { getPublishBlockerMessages } from "./publishPlanMessageHelpers";
import { PublishWarningCallouts } from "./PublishWarningCallouts";
import type {
  PublishBlocker,
  PublishDatasetsPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

function DerivedDatasetMessage({
  blocker,
}: Readonly<{
  blocker: Extract<PublishBlocker, { kind: "derived_dataset_needs_choice" }>;
}>): ReactNode {
  const { i18n } = useLingui();
  return getPublishBlockerMessages(blocker, i18n)[0];
}

function _renderBlocker(blocker: PublishBlocker): ReactNode {
  return match(blocker)
    .with({ kind: "derived_dataset_needs_choice" }, (value) => {
      return <DerivedDatasetMessage blocker={value} />;
    })
    .with({ kind: "missing_columns" }, (value) => {
      return <MissingColumnsMessage blocker={value} />;
    })
    .with({ kind: "no_columns_selected" }, (value) => {
      return <NoColumnsSelectedMessage blocker={value} />;
    })
    .with({ kind: "incomplete_row_filter" }, (value) => {
      return <IncompleteRowFilterMessage blocker={value} />;
    })
    .with({ kind: "missing_chart_columns" }, (value) => {
      return <MissingChartColumnsMessage blocker={value} />;
    })
    .with({ kind: "map_shows_held_back_data" }, (value) => {
      return <MapShowsHeldBackDataMessage blocker={value} />;
    })
    .exhaustive();
}

/** Shows blockers and warnings before the author confirms a publish. */
export function PublishPlanMessages({
  plan,
}: Readonly<{ plan: PublishDatasetsPlan | undefined }>): ReactNode {
  const { t } = useLingui();
  if (!plan) {
    return null;
  }
  const { blockers, warnings } = plan;
  return (
    <>
      {blockers.length > 0 ? (
        <MessageCallout
          color="error"
          title={t`This dashboard can't be published yet`}
        >
          {blockers.map((blocker, index) => {
            return (
              <List.Item key={`${blocker.datasetId}:${blocker.kind}:${index}`}>
                {_renderBlocker(blocker)}
              </List.Item>
            );
          })}
        </MessageCallout>
      ) : null}
      <PublishWarningCallouts warnings={warnings} />
    </>
  );
}
