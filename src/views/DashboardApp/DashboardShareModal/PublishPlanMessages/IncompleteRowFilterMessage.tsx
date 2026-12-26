import { useLingui } from "@lingui/react/macro";
import { getPublishBlockerMessages } from "./publishPlanMessageHelpers";
import type { PublishBlocker } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

type Props = {
  blocker: Extract<PublishBlocker, { kind: "incomplete_row_filter" }>;
};

/** Names the row filter that needs a value. */
export function IncompleteRowFilterMessage({
  blocker,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const [sentence] = getPublishBlockerMessages(blocker, i18n);
  return sentence;
}
