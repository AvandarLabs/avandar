import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { getPublishBlockerMessages } from "./publishPlanMessageHelpers";
import type { PublishBlocker } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

type Props = {
  blocker: Extract<PublishBlocker, { kind: "missing_chart_columns" }>;
};

/** Lists the charts whose columns are unavailable, one sentence per chart. */
export function MissingChartColumnsMessage({
  blocker,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const sentences = getPublishBlockerMessages(blocker, i18n);
  return (
    <Stack gap={4}>
      {sentences.map((sentence, index) => {
        return <div key={`${index}:${sentence}`}>{sentence}</div>;
      })}
    </Stack>
  );
}
