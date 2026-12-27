import { match } from "ts-pattern";
import { DerivedDatasetMessage } from "./DerivedDatasetMessage";
import { IncompleteRowFilterMessage } from "./IncompleteRowFilterMessage";
import { MapShowsHeldBackDataMessage } from "./MapShowsHeldBackDataMessage";
import { MissingChartColumnsMessage } from "./MissingChartColumnsMessage";
import { MissingColumnsMessage } from "./MissingColumnsMessage";
import { NoColumnsSelectedMessage } from "./NoColumnsSelectedMessage";
import type { PublishBlocker } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

/** Renders the localized explanation for a single publish blocker. */
export function PublishBlockerMessage({
  blocker,
}: Readonly<{ blocker: PublishBlocker }>): ReactNode {
  return match(blocker)
    .with({ kind: "derived_dataset_needs_choice" }, (value) => {
      return <DerivedDatasetMessage blocker={value} />;
    })
    .with({ kind: "missing_columns" }, (value) => {
      return <MissingColumnsMessage blocker={value} />;
    })
    .with({ kind: "no_columns_selected" }, (value) => {
      return <NoColumnsSelectedMessage blocker={value} />;
    })
    .with({ kind: "incomplete_row_filter" }, (value) => {
      return <IncompleteRowFilterMessage blocker={value} />;
    })
    .with({ kind: "missing_chart_columns" }, (value) => {
      return <MissingChartColumnsMessage blocker={value} />;
    })
    .with({ kind: "map_shows_held_back_data" }, (value) => {
      return <MapShowsHeldBackDataMessage blocker={value} />;
    })
    .exhaustive();
}
