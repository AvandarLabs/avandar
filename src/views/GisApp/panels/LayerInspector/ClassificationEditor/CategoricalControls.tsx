import { useLingui } from "@lingui/react/macro";
import { ColorInput, TextInput } from "@mantine/core";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type CategoricalColor = Extract<MapLayer.Color, { type: "categorical" }>;

type Props = { layer: MapLayer.T; onLayerChange: LayerChangeHandler };

function _getCategoryKey({
  category,
  index,
}: Readonly<{ category: { value: string }; index: number }>): string {
  return category.value === "" ? `empty-${index}` : category.value;
}

function _applyCategoricalColor({
  onLayerChange,
  color,
}: Readonly<{
  onLayerChange: LayerChangeHandler;
  color: CategoricalColor;
}>): void {
  onLayerChange((current) => {
    return MapLayerUpdates.withLayerColor({ layer: current, color });
  });
}

function _withCategoryValue({
  color,
  index,
  value,
}: Readonly<{
  color: CategoricalColor;
  index: number;
  value: string;
}>): CategoricalColor {
  const categories = color.categories.map((current, currentIndex) => {
    return currentIndex === index ? { ...current, value } : current;
  });
  return { ...color, categories };
}

function _applyCategoryValue({
  onLayerChange,
  color,
  index,
  value,
}: Readonly<{
  onLayerChange: LayerChangeHandler;
  color: CategoricalColor;
  index: number;
  value: string;
}>): void {
  _applyCategoricalColor({
    onLayerChange,
    color: _withCategoryValue({ color, index, value }),
  });
}

/** Edits up to three named categories plus the Other fallback. */
export function CategoricalControls(props: Readonly<Props>): ReactNode {
  const { layer, onLayerChange } = props;
  const { t } = useLingui();
  const { symbology } = layer;
  if (symbology.type === "heatmap" || symbology.color.type !== "categorical") {
    return null;
  }
  const { color } = symbology;
  const visibleCategories = color.categories.slice(0, 3);
  return (
    <>
      {visibleCategories.map((category, index) => {
        return (
          <TextInput
            key={_getCategoryKey({ category, index })}
            label={t`Category ${index + 1}`}
            value={category.value}
            onChange={(event) => {
              _applyCategoryValue({
                onLayerChange,
                color,
                index,
                value: event.currentTarget.value,
              });
            }}
          />
        );
      })}
      <ColorInput
        label={t`Other color`}
        value={color.other.color}
        onChange={(otherColor) => {
          _applyCategoricalColor({
            onLayerChange,
            color: { ...color, other: { ...color.other, color: otherColor } },
          });
        }}
      />
    </>
  );
}
