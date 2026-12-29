import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { withQueryColumn } from "@/views/GisApp/layers/MapLayerUpdates/withQueryColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { CategoricalColor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";

/**
 * A switch to categorical color whose column is only a guess, made before
 * the column counts that pick the default were known.
 */
export type ProvisionalCategories = Readonly<{
  layerId: MapLayer.Id;
  color: CategoricalColor;
  column: QueryColumn.T;
}>;

/**
 * Whether a provisional switch still applies to a layer. It stops applying on
 * another layer, and once the layer has become categorical or a heatmap.
 */
export function isProvisionalSwitchForLayer(
  options: Readonly<{
    layer: MapLayer.T;
    provisional: ProvisionalCategories;
  }>,
): boolean {
  const { layer, provisional } = options;
  return (
    provisional.layerId === layer.id &&
    layer.symbology.type !== "heatmap" &&
    layer.symbology.color.type !== "categorical"
  );
}

/**
 * Applies a provisional switch to its layer. A layer the switch no longer
 * applies to comes back unchanged.
 */
export function withProvisionalCategories(
  options: Readonly<{
    layer: MapLayer.T;
    provisional: ProvisionalCategories | undefined;
  }>,
): MapLayer.T {
  const { layer, provisional } = options;
  if (!provisional || !isProvisionalSwitchForLayer({ layer, provisional })) {
    return layer;
  }
  const { color, column } = provisional;
  return MapLayerUpdates.withLayerColor({
    layer: withQueryColumn({ layer, column }),
    color: { ...color, value: { type: "queryColumn", column: column.id } },
  });
}
