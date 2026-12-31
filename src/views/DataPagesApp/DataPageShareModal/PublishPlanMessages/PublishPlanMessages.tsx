import { useLingui } from "@lingui/react/macro";
import { List } from "@mantine/core";
import { MessageCallout } from "./MessageCallout";
import { PublishBlockerMessage } from "./PublishBlockerMessage";
import { PublishWarningCallouts } from "./PublishWarningCallouts";
import type { PublishDatasetsPlan } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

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
                <PublishBlockerMessage blocker={blocker} />
              </List.Item>
            );
          })}
        </MessageCallout>
      ) : null}
      <PublishWarningCallouts warnings={warnings} />
    </>
  );
}
