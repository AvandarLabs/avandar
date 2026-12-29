import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { SymbologyOptions } from "@/views/GisApp/panels/LayerInspector/StyleSection/SymbologyOptions/SymbologyOptions";
import css from "@/views/GisApp/panels/LayerInspector/StyleSection/SymbologyTypeControl/SymbologyTypeControl.module.css";
import { useSymbologyTypeChange } from "@/views/GisApp/panels/LayerInspector/StyleSection/useSymbologyTypeChange";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { AvailableSymbologyType } from "@/views/GisApp/panels/LayerInspector/StyleSection/SymbologyOptions/SymbologyOptions.constants";
import type { ReactNode } from "react";

type Props = { layer: MapLayer.T; onLayerChange: LayerChangeHandler };

function _isPointProducingBinding(layer: MapLayer.T): boolean {
  const binding = layer.geoBinding;
  return (
    (binding?.type === "latLngColumns" &&
      binding.latitude !== undefined &&
      binding.longitude !== undefined) ||
    (binding?.type === "geometryColumn" && binding.family === "point")
  );
}

function _isSymbologyOptionAvailable({
  layer,
  isDensityAvailable,
  type,
}: Readonly<{
  layer: MapLayer.T;
  isDensityAvailable: boolean;
  type: AvailableSymbologyType;
}>): boolean {
  if (layer.sensitivity.mode === "aggregateOnly") {
    return false;
  }
  return type === "cluster" || type === "heatmap" ? isDensityAvailable : true;
}

function useSymbologyHint({
  layer,
  isDensityAvailable,
}: Readonly<{
  layer: MapLayer.T;
  isDensityAvailable: boolean;
}>): string | undefined {
  const { t } = useLingui();
  if (layer.sensitivity.mode === "aggregateOnly") {
    return t`Aggregate-only layers require an area-producing binding.`;
  }
  if (!isDensityAvailable) {
    return t`Cluster and Heat require a complete point-producing binding.`;
  }
  return undefined;
}

/** Selects the layer's symbol type while retaining each type's settings. */
export function SymbologyTypeControl(props: Readonly<Props>): ReactNode {
  const { layer, onLayerChange } = props;
  const { t } = useLingui();
  const onTypeChange = useSymbologyTypeChange({ layer, onLayerChange });
  const isDensityAvailable =
    layer.sensitivity.mode !== "aggregateOnly" &&
    _isPointProducingBinding(layer);
  const hint = useSymbologyHint({ layer, isDensityAvailable });
  const labels = {
    circle: t`Point`,
    proportionalSymbol: t`Sized`,
    cluster: t`Cluster`,
    heatmap: t`Heat`,
  };
  return (
    <div>
      <Text component="span" size="xs" fw={500} id="gis-symbology-label">
        {t`Symbol`}
      </Text>
      <div
        className={css.symbologyTypeControlGroup}
        role="group"
        aria-labelledby="gis-symbology-label"
      >
        <SymbologyOptions
          activeType={layer.symbology.type}
          labels={labels}
          isOptionAvailable={(type) => {
            return _isSymbologyOptionAvailable({
              layer,
              isDensityAvailable,
              type,
            });
          }}
          onTypeChange={onTypeChange}
        />
      </div>
      {hint ? (
        <Text component="p" size="xs" c="dimmed" id="gis-symbology-hint">
          {hint}
        </Text>
      ) : null}
    </div>
  );
}
