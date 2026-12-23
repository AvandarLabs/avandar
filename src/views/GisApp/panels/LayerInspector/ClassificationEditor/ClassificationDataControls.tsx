import { ClassificationHistogram } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationHistogram/ClassificationHistogram";
import { NoDataControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/NoDataControls";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ClassificationCardinalityController } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useClassificationCardinalityController";
import type { ReactNode } from "react";

type Props = {
  controller: ClassificationCardinalityController;
  color: MapLayer.Color;
};

/**
 * What `ClassificationEditor` shows below the color mode's own controls: how
 * missing values are drawn, and a histogram of a classified color's counts.
 */
export function ClassificationDataControls({
  controller,
  color,
}: Readonly<Props>): ReactNode {
  const { displayedLayer: layer, onDisplayedLayerChange } = controller;
  return (
    <>
      <NoDataControls layer={layer} onLayerChange={onDisplayedLayerChange} />
      {color.type !== "single" ? (
        <ClassificationHistogram
          entries={layer.legend.entries}
          isCategorical={color.type === "categorical"}
        />
      ) : null}
    </>
  );
}
