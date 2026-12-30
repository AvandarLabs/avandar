import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { CategoricalClassRow } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList/CategoricalClassRow/CategoricalClassRow";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  category: MapLayer.CategoryColor;
  index: number;
  count: number | undefined;
  swatchAriaLabel: string;
  inputAriaLabel: string;
  onLayerChange: LayerChangeHandler;
};

/**
 * The editable row of one saved category, which `CategoricalClassList`
 * renders for each category.
 */
export function CategoryRow({
  category,
  index,
  count,
  swatchAriaLabel,
  inputAriaLabel,
  onLayerChange,
}: Readonly<Props>): ReactNode {
  return (
    <CategoricalClassRow
      color={category.color}
      label={category.label}
      placeholder={category.value}
      swatchAriaLabel={swatchAriaLabel}
      inputAriaLabel={inputAriaLabel}
      count={count}
      onColorChange={(nextColor) => {
        onLayerChange((currentLayer) => {
          return MapLayerUpdates.withCategoryColor({
            layer: currentLayer,
            categoryIndex: index,
            color: nextColor,
          });
        });
      }}
      onLabelChange={(nextLabel) => {
        onLayerChange((currentLayer) => {
          return MapLayerUpdates.withCategoryLabel({
            layer: currentLayer,
            categoryIndex: index,
            label: nextLabel,
          });
        });
      }}
    />
  );
}
