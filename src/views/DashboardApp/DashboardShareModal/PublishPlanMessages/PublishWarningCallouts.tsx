import { useLingui } from "@lingui/react/macro";
import { List } from "@mantine/core";
import { HeldBackColumnsMessage } from "@/views/DashboardApp/DashboardShareModal/PublishPlanMessages/HeldBackColumnsMessage";
import { MessageCallout } from "@/views/DashboardApp/DashboardShareModal/PublishPlanMessages/MessageCallout";
import { PublishesEveryColumnMessage } from "@/views/DashboardApp/DashboardShareModal/PublishPlanMessages/PublishesEveryColumnMessage";
import type { PublishDatasetsPlan } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

/** Renders warning callouts for held-back or all-column publish warnings. */
export function PublishWarningCallouts({
  warnings,
}: Readonly<{
  warnings: ReadonlyArray<PublishDatasetsPlan["warnings"][number]>;
}>): ReactNode {
  const { t } = useLingui();
  const heldBackColumns = warnings.filter((warning) => {
    return warning.kind === "held_back_columns";
  });
  const everyColumn = warnings.filter((warning) => {
    return warning.kind === "publishes_every_column";
  });
  return (
    <>
      {heldBackColumns.length > 0 ? (
        <MessageCallout
          color="warning"
          title={t`Some charts use data you are not publishing`}
        >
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
        <MessageCallout
          color="warning"
          title={t`Every column will be published`}
        >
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
