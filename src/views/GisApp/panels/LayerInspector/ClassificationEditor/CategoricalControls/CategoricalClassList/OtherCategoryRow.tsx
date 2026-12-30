import { useLingui } from "@lingui/react/macro";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { CategoricalClassRow } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList/CategoricalClassRow/CategoricalClassRow";
import type { CategoricalColor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  other: CategoricalColor["other"];
  otherCount: number | undefined;
  onLayerChange: LayerChangeHandler;
};

/**
 * The editable row of the Other class, which `CategoricalClassList` renders
 * after the saved categories.
 */
export function OtherCategoryRow({
  other,
  otherCount,
  onLayerChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const displayCount =
    otherCount !== undefined && otherCount > 0 ? otherCount : undefined;
  return (
    <CategoricalClassRow
      color={other.color}
      label={other.label}
      placeholder={t`Other`}
      swatchAriaLabel={t`Other color`}
      inputAriaLabel={t`Other label`}
      count={displayCount}
      onColorChange={(nextColor) => {
        onLayerChange((currentLayer) => {
          return MapLayerUpdates.withCategoryOtherColor({
            layer: currentLayer,
            color: nextColor,
          });
        });
      }}
      onLabelChange={(nextLabel) => {
        onLayerChange((currentLayer) => {
          return MapLayerUpdates.withCategoryOtherLabel({
            layer: currentLayer,
            label: nextLabel,
          });
        });
      }}
    />
  );
}
