import { Trans } from "@lingui/react/macro";
import { ApproximateFeatureCount } from "@/views/GisApp/panels/FeatureListDrawer/ApproximateFeatureCount";
import { FeatureListMessage } from "@/views/GisApp/panels/FeatureListDrawer/FeatureListMessage";
import { FeatureListRows } from "@/views/GisApp/panels/FeatureListDrawer/FeatureListRows";
import type { MapLayerFeatureList } from "@/clients/maps/MapLayerFeatureList/MapLayerFeatureList.types";
import type { FeatureListQueryState } from "@/views/GisApp/panels/FeatureListDrawer/useFeatureListQuery";
import type { ReactNode } from "react";

type Props = {
  state: FeatureListQueryState;
  onRowClick: (row: MapLayerFeatureList["rows"][number]) => void;
};

/**
 * The feature list drawer's content: a count, then either the table with a
 * CSV download or, for approximate locations, why rows are hidden.
 * Rendered by `FeatureListDrawer`.
 */
export function FeatureListBody({ state, onRowClick }: Props): ReactNode {
  if (state.access === "unavailable") {
    return (
      <FeatureListMessage>
        <Trans>This layer's features cannot be listed.</Trans>
      </FeatureListMessage>
    );
  }
  if (state.error) {
    return (
      <FeatureListMessage isError>
        <Trans>The feature list could not load.</Trans>
      </FeatureListMessage>
    );
  }
  if (state.access === "countOnly" && state.count !== undefined) {
    return <ApproximateFeatureCount count={state.count} />;
  }
  if (state.access === "rows" && state.list) {
    return <FeatureListRows list={state.list} onRowClick={onRowClick} />;
  }
  return (
    <FeatureListMessage>
      <Trans>Loading features...</Trans>
    </FeatureListMessage>
  );
}
