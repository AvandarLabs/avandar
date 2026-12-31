import { useLingui } from "@lingui/react/macro";
import type { PublishWarning } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

type Props = {
  warning: Extract<PublishWarning, { kind: "publishes_every_column" }>;
};

/** Explains when the default data scope includes every column of a dataset. */
export function PublishesEveryColumnMessage({
  warning,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { datasetName } = warning;
  return t`Every column of "${datasetName}" will be published, not only those the charts show. To publish fewer, choose them under "Advanced options".`;
}
