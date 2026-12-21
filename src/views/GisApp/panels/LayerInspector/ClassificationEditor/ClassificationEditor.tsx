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
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  /** Lowest and highest classified value, from the layer's view state. */
  classifiedValueDomain?: readonly [number, number];
  /** True when the layer is currently rendered via DuckDB point aggregation. */
  isAggregated?: boolean;
  onLayerChange: LayerChangeHandler;
  onBack: () => void;
};

type ModeControlsOptions = Readonly<{
  layer: MapLayer.T;
  color: MapLayer.Color;
  isPlacesLayer: boolean;
  cardinality: ReturnType<typeof useClassificationCardinalityController>;
  isAggregated: boolean;
  classifiedValueDomain?: readonly [number, number];
  onLayerChange: LayerChangeHandler;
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
  if (options.color.type === "graduated") {
    return (
      <GraduatedControls
        layer={options.layer}
        color={options.color}
        manualBreaks={_getManualBreaks({
          layer: options.layer,
          color: options.color,
        })}
        classifiedValueDomain={options.classifiedValueDomain}
        onLayerChange={options.onLayerChange}
      />
    );
  }
  if (options.color.type === "categorical") {
    return (
      <CategoricalControls
        layer={options.layer}
        isPlacesLayer={options.isPlacesLayer}
        isAwaitingDefaultColumn={options.cardinality.isAwaitingDefaultColumn}
        isAggregated={options.isAggregated}
        onLayerChange={options.onLayerChange}
        onUserEdit={() => {
          options.cardinality.onPendingCardinalityUpgrade(undefined);
        }}
      />
    );
  }
  return null;
}

function useEditorPlacesState(layer: MapLayer.T): boolean {
  const placesDatasetIds = PlacesStore.usePlacesDatasetIds(
    layer.source.dataSource?.workspaceId,
  );
  return getPlacesLayerDatasetId(layer, placesDatasetIds) !== undefined;
}

/** Focused editor for layer color classification and normalization. */
export function ClassificationEditor(props: Readonly<Props>): ReactNode {
  const { layer, onLayerChange } = props;
  const isPlacesLayer = useEditorPlacesState(layer);
  const cardinality = useClassificationCardinalityController({
    layer,
    isPlacesLayer,
    onLayerChange,
  });
  if (layer.symbology.type === "heatmap") {
    return null;
  }
  const { color } = layer.symbology;
  return (
    <div className={css.classificationEditor}>
      <ClassificationEditorHeader onBack={props.onBack} />
      <ClassificationColorModeSelect
        layer={layer}
        colorType={color.type}
        isPlacesLayer={isPlacesLayer}
        cardinalityCounts={cardinality.cardinalityCounts}
        isCardinalitySettled={cardinality.isCardinalitySettled}
        onPendingCardinalityUpgrade={cardinality.onPendingCardinalityUpgrade}
        onLayerChange={onLayerChange}
      />
      {_renderModeControls({
        layer,
        color,
        isPlacesLayer,
        cardinality,
        isAggregated: props.isAggregated ?? false,
        classifiedValueDomain: props.classifiedValueDomain,
        onLayerChange,
      })}
      <NoDataControls layer={layer} onLayerChange={onLayerChange} />
      {color.type !== "single" && (
        <ClassificationHistogram
          entries={layer.legend.entries}
          isCategorical={color.type === "categorical"}
        />
      )}
    </div>
  );
}
