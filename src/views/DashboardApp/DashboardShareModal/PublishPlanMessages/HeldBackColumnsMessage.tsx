import { useLingui } from "@lingui/react/macro";
import {
  formatPublishNameList,
  getPublishChartName,
} from "./publishPlanMessageHelpers";
import type { PublishWarning } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

type Props = {
  warning: Extract<PublishWarning, { kind: "held_back_columns" }>;
};

/** Names a chart that uses columns outside the author's selection. */
export function HeldBackColumnsMessage({
  warning,
}: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  const { datasetName, columnNames } = warning;
  const chartName = getPublishChartName(warning.chartName, i18n);
  if (columnNames === "unknown") {
    return t`We couldn't check which columns "${chartName}" uses from "${datasetName}". Look at the published dashboard to make sure it works.`;
  }
  const columns = formatPublishNameList(columnNames, i18n.locale);
  return t`"${chartName}" uses ${columns} from "${datasetName}". People who open the published dashboard won't see that data.`;
}
