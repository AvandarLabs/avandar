import { useLingui } from "@lingui/react/macro";
import { List } from "@mantine/core";
import { match } from "ts-pattern";
import { HeldBackColumnsMessage } from "./HeldBackColumnsMessage";
import { IncompleteRowFilterMessage } from "./IncompleteRowFilterMessage";
import { MessageCallout } from "./MessageCallout";
import { MapShowsHeldBackDataMessage } from "./MapShowsHeldBackDataMessage";
import { MissingChartColumnsMessage } from "./MissingChartColumnsMessage";
import { MissingColumnsMessage } from "./MissingColumnsMessage";
import { NoColumnsSelectedMessage } from "./NoColumnsSelectedMessage";
import { PublishesEveryColumnMessage } from "./PublishesEveryColumnMessage";
import type {
  PublishBlocker,
  PublishDatasetsPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

function _renderBlocker(blocker: PublishBlocker): ReactNode {
  return match(blocker)
    .with({ kind: "missing_columns" }, (value) => <MissingColumnsMessage blocker={value} />)
    .with({ kind: "no_columns_selected" }, (value) => <NoColumnsSelectedMessage blocker={value} />)
    .with({ kind: "incomplete_row_filter" }, (value) => <IncompleteRowFilterMessage blocker={value} />)
    .with({ kind: "missing_chart_columns" }, (value) => <MissingChartColumnsMessage blocker={value} />)
    .with({ kind: "map_shows_held_back_data" }, (value) => <MapShowsHeldBackDataMessage blocker={value} />)
    .exhaustive();
}

/** Shows blockers and warnings before the author confirms a publish. */
export function PublishPlanMessages({ plan }: Readonly<{ plan: PublishDatasetsPlan | undefined }>): ReactNode {
  const { t } = useLingui();
  if (!plan) {
    return null;
  }
  const { blockers, warnings } = plan;
  const heldBackColumns = warnings.filter((warning) => {
    return warning.kind === "held_back_columns";
  });
  const everyColumn = warnings.filter((warning) => {
    return warning.kind === "publishes_every_column";
  });

  return (
    <>
      {blockers.length > 0 ? (
        <MessageCallout color="error" title={t`This dashboard can't be published yet`}>
          {blockers.map((blocker, index) => {
            return <List.Item key={`${blocker.datasetId}:${blocker.kind}:${index}`}>{_renderBlocker(blocker)}</List.Item>;
          })}
        </MessageCallout>
      ) : null}
      {heldBackColumns.length > 0 ? (
        <MessageCallout color="warning" title={t`Some charts use data you are not publishing`}>
          {heldBackColumns.map((warning) => {
            return (
              <List.Item key={`${warning.datasetId}:${warning.blockId}`}>
                <HeldBackColumnsMessage warning={warning} />
              </List.Item>
            );
          })}
        </MessageCallout>
      ) : null}
      {everyColumn.length > 0 ? (
        <MessageCallout color="warning" title={t`Every column will be published`}>
          {everyColumn.map((warning) => {
            return (
              <List.Item key={warning.datasetId}>
                <PublishesEveryColumnMessage warning={warning} />
              </List.Item>
            );
          })}
        </MessageCallout>
      ) : null}
    </>
  );
}
