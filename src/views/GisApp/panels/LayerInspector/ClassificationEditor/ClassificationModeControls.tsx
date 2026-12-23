import { isDefined, prop } from "@avandar/utils";
import { match } from "ts-pattern";
import { CategoricalControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalControls";
import { GraduatedControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/GraduatedControls/GraduatedControls";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ClassificationCardinalityController } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useClassificationCardinalityController";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  controller: ClassificationCardinalityController;
  color: MapLayer.Color;
  isPlacesLayer: boolean;
  isAggregated: boolean | undefined;
  classifiedValueDomain: readonly [number, number] | undefined;
  onLayerChange: LayerChangeHandler;
};

function _getManualBreaks(
  options: Readonly<{ layer: MapLayer.T; color: MapLayer.Color }>,
): number[] {
  const { layer, color } = options;
  return color.type === "graduated" && color.classification.method === "manual"
    ? [...color.classification.breaks]
    : layer.legend.breaks.map(prop("upper")).filter(isDefined);
}

/**
 * The controls for the color mode `ClassificationEditor` is showing. A single
 * color has none.
 */
export function ClassificationModeControls({
  controller,
  color,
  isPlacesLayer,
  isAggregated,
  classifiedValueDomain,
  onLayerChange,
}: Readonly<Props>): ReactNode {
  const { displayedLayer: layer } = controller;
  return match(color)
    .with({ type: "graduated" }, (graduatedColor) => {
      return (
        <GraduatedControls
          layer={layer}
          color={graduatedColor}
          manualBreaks={_getManualBreaks({ layer, color: graduatedColor })}
          classifiedValueDomain={classifiedValueDomain}
          onLayerChange={onLayerChange}
        />
      );
    })
    .with({ type: "categorical" }, () => {
      return (
        <CategoricalControls
          layer={layer}
          isPlacesLayer={isPlacesLayer}
          isAwaitingDefaultColumn={controller.isAwaitingDefaultColumn}
          isAggregated={isAggregated}
          onColumnChange={controller.onCategoryColumnChange}
          onLayerChange={onLayerChange}
        />
      );
    })
    .with({ type: "single" }, () => {
      return null;
    })
    .exhaustive();
}
