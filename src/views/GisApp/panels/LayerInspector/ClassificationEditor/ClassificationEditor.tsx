import { Model } from "@avandar/models";
import { VirtualPlacesStore as PlacesStore } from "@/clients/places/VirtualPlacesStore/VirtualPlacesStore";
import { ClassificationColorModeSelect } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationColorModeSelect";
import { ClassificationDataControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationDataControls";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor.module.css";
import { ClassificationEditorHeader } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditorHeader";
import { ClassificationModeControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationModeControls";
import { useClassificationCardinalityController } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useClassificationCardinalityController";
import { getPlacesLayerDatasetId } from "@/views/GisApp/places/getPlacesLayerDatasetId/getPlacesLayerDatasetId";
import { useKnownPlacesDatasetIds } from "@/views/GisApp/places/useKnownPlacesDatasetIds";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { EditorPlacesStatus } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useClassificationCardinalityController";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  /** Lowest and highest classified value, from the layer's view state. */
  classifiedValueDomain?: readonly [number, number];
  /**
   * True when the layer is currently rendered via DuckDB point aggregation,
   * and undefined until its data has loaded.
   */
  isAggregated?: boolean;
  onLayerChange: LayerChangeHandler;
  onBack: () => void;
};

/**
 * Places are stored as virtual datasets, so only a virtual dataset can still
 * turn out to be one while the workspace's list of them is unresolved.
 */
function useEditorPlacesStatus(layer: MapLayer.T): EditorPlacesStatus {
  const { dataSource } = layer.source;
  const { datasetIds, isResolved } = PlacesStore.usePlacesDatasetLookup(
    dataSource?.workspaceId,
  );
  const knownDatasetIds = useKnownPlacesDatasetIds(datasetIds);
  if (getPlacesLayerDatasetId(layer, knownDatasetIds) !== undefined) {
    return "places";
  }
  const isVirtualDataset =
    dataSource !== undefined &&
    Model.isOfModelType(dataSource, "Dataset") &&
    dataSource.sourceType === "virtual";
  return isVirtualDataset && !isResolved ? "unknown" : "notPlaces";
}

/** Focused editor for layer color classification and normalization. */
export function ClassificationEditor({
  layer,
  classifiedValueDomain,
  isAggregated,
  onLayerChange,
  onBack,
}: Readonly<Props>): ReactNode {
  const placesStatus = useEditorPlacesStatus(layer);
  const isPlacesLayer = placesStatus !== "notPlaces";
  const controller = useClassificationCardinalityController({
    layer,
    placesStatus,
    onLayerChange,
  });
  const { displayedLayer } = controller;
  if (displayedLayer.symbology.type === "heatmap") {
    return null;
  }
  const { color } = displayedLayer.symbology;
  return (
    <div className={css.classificationEditor}>
      <ClassificationEditorHeader onBack={onBack} />
      <ClassificationColorModeSelect
        layer={layer}
        colorType={color.type}
        isPlacesLayer={isPlacesLayer}
        cardinality={controller.cardinality}
        onProvisionalCategoriesChange={controller.onProvisionalCategoriesChange}
        onLayerChange={onLayerChange}
      />
      <ClassificationModeControls
        controller={controller}
        color={color}
        isPlacesLayer={isPlacesLayer}
        isAggregated={isAggregated}
        classifiedValueDomain={classifiedValueDomain}
        onLayerChange={onLayerChange}
      />
      <ClassificationDataControls controller={controller} color={color} />
    </div>
  );
}
