import { useLingui } from "@lingui/react/macro";
import { clsx } from "clsx";
import { useState } from "react";
import { getMapLayerOperationalState } from "@/views/GisApp/layers/getMapLayerOperationalState/getMapLayerOperationalState";
import css from "@/views/GisApp/panels/MapStatusCard/MapStatusCard.module.css";
import { MapStatusContent } from "@/views/GisApp/panels/MapStatusCard/MapStatusContent";
import { MapStatusIcon } from "@/views/GisApp/panels/MapStatusCard/MapStatusIcon";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { MapLayerViewState } from "@/views/GisApp/layers/MapLayerViewState.types";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T | undefined;
  viewState: MapLayerViewState | undefined;

  /** Opens the selected layer's Filter section. */
  onReviewFilter: () => void;

  /** Opens the selected layer's coordinate validation report. */
  onSeeWhy: () => void;
};

function _getStatusIconClassName({
  status,
  hasPartialMapping,
}: Readonly<{
  status: MapLayerViewState["status"];
  hasPartialMapping: boolean;
}>): string {
  return clsx(
    css.mapStatusCardIcon,
    status === "error" && css.mapStatusCardIconDanger,
    hasPartialMapping && css.mapStatusCardIconWarning,
    (status === "loading" || status === "empty") && css.mapStatusCardIconInfo,
  );
}

function _shouldHideStatusCard(viewState: MapLayerViewState): boolean {
  const operationalState = getMapLayerOperationalState(viewState);
  return (
    operationalState.type === "unbound" || operationalState.type === "ready"
  );
}

/** The selected layer's status, when it needs an action. */
export function MapStatusCard(props: Readonly<Props>): ReactNode {
  const { layer, viewState, onReviewFilter, onSeeWhy } = props;
  const { i18n } = useLingui();
  const [areDetailsOpen, setAreDetailsOpen] = useState(false);
  if (!layer || !viewState || _shouldHideStatusCard(viewState)) {
    return null;
  }
  const { status } = viewState;
  const hasPartialMapping =
    viewState.status === "ready" && viewState.droppedRowCount > 0;
  const totalRowCount = viewState.featureCount + viewState.droppedRowCount;
  const onToggleDetails = (): void => {
    setAreDetailsOpen((current) => {
      return !current;
    });
  };
  return (
    <div
      className={css.mapStatusCard}
      role={viewState.status === "error" ? "alert" : "status"}
    >
      <span
        className={_getStatusIconClassName({ status, hasPartialMapping })}
        aria-hidden
      >
        <MapStatusIcon status={status} hasPartialMapping={hasPartialMapping} />
      </span>
      <span>
        <MapStatusContent
          layer={layer}
          viewState={viewState}
          hasPartialMapping={hasPartialMapping}
          totalRowCount={totalRowCount}
          i18n={i18n}
          areDetailsOpen={areDetailsOpen}
          onToggleDetails={onToggleDetails}
          onReviewFilter={onReviewFilter}
          onSeeWhy={onSeeWhy}
        />
      </span>
    </div>
  );
}
