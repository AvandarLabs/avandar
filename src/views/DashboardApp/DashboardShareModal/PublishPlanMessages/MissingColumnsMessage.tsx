import { useLingui } from "@lingui/react/macro";
import { getPublishBlockerMessages } from "./publishPlanMessageHelpers";
import type { PublishBlocker } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

type Props = { blocker: Extract<PublishBlocker, { kind: "missing_columns" }> };

/** Explains which selected columns are missing. */
export function MissingColumnsMessage({ blocker }: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const [sentence] = getPublishBlockerMessages(blocker, i18n);
  return sentence;
}
