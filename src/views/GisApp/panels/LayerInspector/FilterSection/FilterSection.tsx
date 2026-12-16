import { useLingui } from "@lingui/react/macro";
import { QueryFiltersField } from "@/views/DataExplorerApp/QueryForm/QueryFiltersField/QueryFiltersField";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { ApplyAoiFilterSwitch } from "@/views/GisApp/panels/LayerInspector/FilterSection/ApplyAoiFilterSwitch";
import { SpatialFilterSelect } from "@/views/GisApp/panels/LayerInspector/FilterSection/SpatialFilterSelect";
import { InspectorSection } from "@/views/GisApp/panels/LayerInspector/InspectorSection/InspectorSection";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

const EMPTY_LAYERS: readonly MapLayer.T[] = [];

type Props = {
  layer: MapLayer.T;
  layers?: readonly MapLayer.T[];
  onLayerChange: LayerChangeHandler;
  focusRequest?: number;
  showApplyAoiFilterSwitch?: boolean;
};

function _applyLayerFilters({
  onLayerChange,
  filters,
}: Readonly<{
  onLayerChange: LayerChangeHandler;
  filters: MapLayer.T["source"]["filters"];
}>): void {
  onLayerChange((current) => {
    return MapLayerUpdates.withFilters({ layer: current, filters });
  });
}

/** Renders the source filter tree and its top-level rule count. */
export function FilterSection(props: Readonly<Props>): ReactNode {
  const {
    layer,
    layers = EMPTY_LAYERS,
    onLayerChange,
    focusRequest,
    showApplyAoiFilterSwitch = true,
  } = props;
  const { t } = useLingui();
  const filterCount = layer.source.filters.rules.length;
  const showSwitch =
    showApplyAoiFilterSwitch && layer.geoBinding?.type !== "bufferOfLayer";
  const note =
    filterCount === 0
      ? undefined
      : filterCount === 1
        ? t`1 filter`
        : t`${filterCount} filters`;

  return (
    <InspectorSection title={t`Filter`} focusRequest={focusRequest} note={note}>
      {showSwitch ? (
        <>
          <ApplyAoiFilterSwitch layer={layer} onLayerChange={onLayerChange} />
          <SpatialFilterSelect
            layer={layer}
            layers={layers}
            onLayerChange={onLayerChange}
          />
        </>
      ) : null}
      <QueryFiltersField
        columns={layer.source.sourceColumns ?? []}
        value={layer.source.filters}
        onChange={(filters) => {
          _applyLayerFilters({ onLayerChange, filters });
        }}
      />
    </InspectorSection>
  );
}
