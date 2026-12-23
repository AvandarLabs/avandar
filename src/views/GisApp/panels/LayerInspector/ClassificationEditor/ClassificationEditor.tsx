import { Model } from "@avandar/models";
import { VirtualPlacesStore as PlacesStore } from "@/clients/places/VirtualPlacesStore/VirtualPlacesStore";
import { CategoricalControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalControls";
import { ClassificationColorModeSelect } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationColorModeSelect";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor.module.css";
import { ClassificationEditorHeader } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditorHeader";
import { ClassificationHistogram } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationHistogram/ClassificationHistogram";
import { GraduatedControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/GraduatedControls/GraduatedControls";
import { NoDataControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/NoDataControls";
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

type ModeControlsOptions = Readonly<{
  props: Readonly<Props>;
  color: MapLayer.Color;
  isPlacesLayer: boolean;
  controller: ReturnType<typeof useClassificationCardinalityController>;
}>;

function _getManualBreaks(
  options: Readonly<{ layer: MapLayer.T; color: MapLayer.Color }>,
): number[] {
  const { layer, color } = options;
  if (color.type === "graduated" && color.classification.method === "manual") {
    return [...color.classification.breaks];
  }
  return layer.legend.breaks
    .map(({ upper }) => {
      return upper;
    })
    .filter((value): value is number => {
      return value !== undefined;
    });
}

function _renderModeControls(options: ModeControlsOptions): ReactNode {
  const { props, color, isPlacesLayer, controller } = options;
  const { displayedLayer: layer } = controller;
  if (color.type === "graduated") {
    return (
      <GraduatedControls
        layer={layer}
        color={color}
        manualBreaks={_getManualBreaks({ layer, color })}
        classifiedValueDomain={props.classifiedValueDomain}
        onLayerChange={props.onLayerChange}
      />
    );
  }
  if (color.type === "categorical") {
    return (
      <CategoricalControls
        layer={layer}
        isPlacesLayer={isPlacesLayer}
        isAwaitingDefaultColumn={controller.isAwaitingDefaultColumn}
        isAggregated={props.isAggregated}
        onColumnChange={controller.onCategoryColumnChange}
        onLayerChange={props.onLayerChange}
      />
    );
  }
  return null;
}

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
export function ClassificationEditor(props: Readonly<Props>): ReactNode {
  const { layer, onLayerChange } = props;
  const placesStatus = useEditorPlacesStatus(layer);
  const isPlacesLayer = placesStatus !== "notPlaces";
  const controller = useClassificationCardinalityController({
    layer,
    placesStatus,
    onLayerChange,
  });
  const { displayedLayer, onDisplayedLayerChange } = controller;
  if (displayedLayer.symbology.type === "heatmap") {
    return null;
  }
  const { color } = displayedLayer.symbology;
  return (
    <div className={css.classificationEditor}>
      <ClassificationEditorHeader onBack={props.onBack} />
      <ClassificationColorModeSelect
        layer={layer}
        colorType={color.type}
        isPlacesLayer={isPlacesLayer}
        cardinality={controller.cardinality}
        onProvisionalCategoriesChange={controller.onProvisionalCategoriesChange}
        onLayerChange={onLayerChange}
      />
      {_renderModeControls({ props, color, isPlacesLayer, controller })}
      <NoDataControls
        layer={displayedLayer}
        onLayerChange={onDisplayedLayerChange}
      />
      {color.type !== "single" && (
        <ClassificationHistogram
          entries={displayedLayer.legend.entries}
          isCategorical={color.type === "categorical"}
        />
      )}
    </div>
  );
}
