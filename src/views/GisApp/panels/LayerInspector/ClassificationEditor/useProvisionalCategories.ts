import { useState } from "react";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { withQueryColumn } from "@/views/GisApp/layers/MapLayerUpdates/withQueryColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { CategoricalColor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";

/**
 * A switch to categorical color whose column is only a guess, made before
 * the column counts that pick the default were known.
 */
export type ProvisionalCategories = Readonly<{
  layerId: MapLayer.Id;
  color: CategoricalColor;
  column: QueryColumn.T;
}>;

/** State returned by {@link useProvisionalCategories}. */
type ProvisionalCategoriesState = Readonly<{
  /** The layer's unconfirmed switch, if it has one. */
  provisionalCategories: ProvisionalCategories | undefined;
  setProvisionalCategories: (
    provisional: ProvisionalCategories | undefined,
  ) => void;
  /** The layer with its unconfirmed switch applied, for display only. */
  displayedLayer: MapLayer.T;
  /** Saves the picked category column, and no guessed one. */
  onCategoryColumnChange: (column: QueryColumn.T) => void;
  /** Edits the unconfirmed switch if there is one, or else the layer. */
  onDisplayedLayerChange: LayerChangeHandler;
}>;

function _hasUnclassifiedColor(layer: MapLayer.T): boolean {
  return (
    layer.symbology.type !== "heatmap" &&
    layer.symbology.color.type !== "categorical"
  );
}

/**
 * Applies a provisional switch to its layer. Any other layer, and one that
 * has become categorical or a heatmap in the meantime, comes back unchanged.
 */
export function withProvisionalCategories(
  options: Readonly<{
    layer: MapLayer.T;
    provisional: ProvisionalCategories | undefined;
  }>,
): MapLayer.T {
  const { layer, provisional } = options;
  if (provisional?.layerId !== layer.id || !_hasUnclassifiedColor(layer)) {
    return layer;
  }
  const { color, column } = provisional;
  return MapLayerUpdates.withLayerColor({
    layer: withQueryColumn({ layer, column }),
    color: { ...color, value: { type: "queryColumn", column: column.id } },
  });
}

/**
 * Holds a switch to categorical color outside the layer until its column is
 * confirmed, by the column counts or by the user. `ClassificationEditor`
 * shows it as if it were saved. Closing the editor discards it, so the map
 * never saves a classification with a guessed column and no categories.
 */
export function useProvisionalCategories(
  options: Readonly<{ layer: MapLayer.T; onLayerChange: LayerChangeHandler }>,
): ProvisionalCategoriesState {
  const { layer, onLayerChange } = options;
  const [stored, setStored] = useState<ProvisionalCategories | undefined>();
  const provisional =
    stored?.layerId === layer.id && _hasUnclassifiedColor(layer)
      ? stored
      : undefined;
  const displayedLayer = withProvisionalCategories({ layer, provisional });
  const onCategoryColumnChange = (column: QueryColumn.T): void => {
    setStored(undefined);
    onLayerChange((current) => {
      // The picked column replaces the guess before anything is saved. A
      // guessed column added to the query would be published with the map.
      return MapLayerUpdates.withCategoryColumn({
        layer: withProvisionalCategories({
          layer: current,
          provisional: provisional ? { ...provisional, column } : undefined,
        }),
        column,
      });
    });
  };
  const onDisplayedLayerChange: LayerChangeHandler = (update) => {
    if (!provisional) {
      onLayerChange(update);
      return;
    }
    const { symbology } = update(displayedLayer);
    if (
      symbology.type !== "heatmap" &&
      symbology.color.type === "categorical"
    ) {
      setStored({ ...provisional, color: symbology.color });
    }
  };
  return {
    provisionalCategories: provisional,
    setProvisionalCategories: setStored,
    displayedLayer,
    onCategoryColumnChange,
    onDisplayedLayerChange,
  };
}
