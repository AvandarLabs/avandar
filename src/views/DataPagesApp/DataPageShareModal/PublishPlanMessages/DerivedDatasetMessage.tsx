import { useLingui } from "@lingui/react/macro";
import { publishBlockerMessages } from "./publishPlanMessageHelpers";
import type { PublishBlocker } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

/** Explains why a derived dataset needs an explicit publish choice. */
export function DerivedDatasetMessage({
  blocker,
}: Readonly<{
  blocker: Extract<PublishBlocker, { kind: "derived_dataset_needs_choice" }>;
}>): ReactNode {
  const { i18n } = useLingui();
  return publishBlockerMessages(blocker, i18n)[0];
}
