import { useState } from "react";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import {
  isProvisionalSwitchForLayer,
  withProvisionalCategories,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useProvisionalCategories/provisionalCategoriesHelpers";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ProvisionalCategories } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useProvisionalCategories/provisionalCategoriesHelpers";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";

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
    stored && isProvisionalSwitchForLayer({ layer, provisional: stored })
      ? stored
      : undefined;
  const displayedLayer = withProvisionalCategories({ layer, provisional });
  const onCategoryColumnChange = (column: QueryColumn.T): void => {
    setStored(undefined);
    onLayerChange((currentLayer) => {
      // The picked column replaces the guess before anything is saved. A
      // guessed column added to the query would be published with the map.
      return MapLayerUpdates.withCategoryColumn({
        layer: withProvisionalCategories({
          layer: currentLayer,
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
