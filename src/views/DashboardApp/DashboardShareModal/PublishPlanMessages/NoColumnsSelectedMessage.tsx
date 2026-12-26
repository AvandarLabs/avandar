import { useLingui } from "@lingui/react/macro";
import { getPublishBlockerMessages } from "./publishPlanMessageHelpers";
import type { PublishBlocker } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

type Props = {
  blocker: Extract<PublishBlocker, { kind: "no_columns_selected" }>;
};

/** Asks the author to select columns for the dataset. */
export function NoColumnsSelectedMessage({
  blocker,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const [sentence] = getPublishBlockerMessages(blocker, i18n);
  return sentence;
}
