import { useEffect, useRef } from "react";
import { useColumnCardinalities } from "@/clients/queries/ColumnDistinctValues/useColumnCardinalities";
import { MapLayerData } from "@/views/GisApp/layers/MapLayerData/MapLayerData";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { CategoricalControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalControls";
import { ClassificationColorModeSelect } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationColorModeSelect";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor.module.css";
import { ClassificationEditorHeader } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditorHeader";
import { ClassificationHistogram } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationHistogram/ClassificationHistogram";
import { getCategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalLayerColumns/getCategoricalLayerColumns";
import { getDefaultCategoricalColumn } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getDefaultCategoricalColumn/getDefaultCategoricalColumn";
import { GraduatedControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/GraduatedControls/GraduatedControls";
import { NoDataControls } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/NoDataControls";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { PendingCardinalityUpgrade } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationColorModeSelect";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { MutableRefObject, ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  /** Lowest and highest classified value, from the layer's view state. */
  classifiedValueDomain?: readonly [number, number];
  onLayerChange: LayerChangeHandler;
  onBack: () => void;
};

type PendingUpgradeOptions = Readonly<{
  layer: MapLayer.T;
  cardinalityData: ReadonlyMap<QueryColumn.Id, number> | undefined;
  isCardinalitySuccess: boolean;
  pendingUpgradeRef: MutableRefObject<PendingCardinalityUpgrade | undefined>;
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

function _applySettledUpgrade(
  options: Readonly<{
    current: MapLayer.T;
    initialColumnId: QueryColumn.Id;
    settledColumn: QueryColumn.T;
  }>,
): MapLayer.T {
  const { current, initialColumnId, settledColumn } = options;
  if (
    current.symbology.type === "heatmap" ||
    current.symbology.color.type !== "categorical" ||
    current.symbology.color.value.type !== "queryColumn" ||
    current.symbology.color.value.column !== initialColumnId ||
    current.symbology.color.categories.length > 0
  ) {
    return current;
  }
  return MapLayerUpdates.withCategoryColumn({
    layer: current,
    column: settledColumn,
  });
}

function usePendingCardinalityUpgrade(options: PendingUpgradeOptions): void {
  const {
    layer,
    cardinalityData,
    isCardinalitySuccess,
    pendingUpgradeRef,
    onLayerChange,
  } = options;
  useEffect(() => {
    const pending = pendingUpgradeRef.current;
    if (
      !pending ||
      !isCardinalitySuccess ||
      !cardinalityData ||
      pending.layerId !== layer.id
    ) {
      return;
    }
    pendingUpgradeRef.current = undefined;
    const settledColumn = getDefaultCategoricalColumn({
      columns: getCategoricalLayerColumns(layer),
      countsByColumnId: cardinalityData,
    });
    if (!settledColumn || settledColumn.id === pending.initialColumnId) {
      return;
    }
    onLayerChange((current) => {
      return _applySettledUpgrade({
        current,
        initialColumnId: pending.initialColumnId,
        settledColumn,
      });
    });
  }, [
    cardinalityData,
    isCardinalitySuccess,
    layer,
    onLayerChange,
    pendingUpgradeRef,
  ]);
}

function usePrefetchedCardinalities(layer: MapLayer.T) {
  const categoricalColumns = getCategoricalLayerColumns(layer);
  const candidatePool =
    categoricalColumns.textColumns.length > 0
      ? categoricalColumns.textColumns
      : categoricalColumns.otherColumns;
  const hasActiveFilters = layer.source.filters.rules.length > 0;
  const hasReadyFilters = MapLayerData.hasReadySourceFilters({
    layer,
    stack: [layer],
  });
  const useFilters = hasActiveFilters && hasReadyFilters;
  return useColumnCardinalities({
    dataSource: layer.source.dataSource,
    columns: candidatePool,
    filters: useFilters ? layer.source.filters : undefined,
    sourceColumns: useFilters ? layer.source.sourceColumns : undefined,
    enabled: candidatePool.length > 0 && hasReadyFilters,
  });
}

type ModeControlsOptions = Readonly<{
  layer: MapLayer.T;
  color: MapLayer.Color;
  classifiedValueDomain?: readonly [number, number];
  onLayerChange: LayerChangeHandler;
  onCategoricalEdit: () => void;
}>;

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
        onLayerChange={options.onLayerChange}
        onUserEdit={options.onCategoricalEdit}
      />
    );
  }
  return null;
}

function useCardinalityController(
  options: Readonly<{ layer: MapLayer.T; onLayerChange: LayerChangeHandler }>,
) {
  const pendingUpgradeRef = useRef<PendingCardinalityUpgrade | undefined>(
    undefined,
  );
  const cardinalityQuery = usePrefetchedCardinalities(options.layer);
  usePendingCardinalityUpgrade({
    layer: options.layer,
    cardinalityData: cardinalityQuery.data,
    isCardinalitySuccess: cardinalityQuery.isSuccess,
    pendingUpgradeRef,
    onLayerChange: options.onLayerChange,
  });
  return {
    cardinalityCounts: cardinalityQuery.data,
    isCardinalitySettled: cardinalityQuery.isSuccess,
    onPendingCardinalityUpgrade: (
      pending: PendingCardinalityUpgrade | undefined,
    ) => {
      pendingUpgradeRef.current = pending;
    },
  };
}

/** Focused editor for layer color classification and normalization. */
export function ClassificationEditor(props: Readonly<Props>): ReactNode {
  const { layer, classifiedValueDomain, onLayerChange, onBack } = props;
  const cardinality = useCardinalityController({ layer, onLayerChange });
  if (layer.symbology.type === "heatmap") {
    return null;
  }
  const { color } = layer.symbology;
  return (
    <div className={css.classificationEditor}>
      <ClassificationEditorHeader onBack={onBack} />
      <ClassificationColorModeSelect
        layer={layer}
        colorType={color.type}
        cardinalityCounts={cardinality.cardinalityCounts}
        isCardinalitySettled={cardinality.isCardinalitySettled}
        onPendingCardinalityUpgrade={cardinality.onPendingCardinalityUpgrade}
        onLayerChange={onLayerChange}
      />
      {_renderModeControls({
        layer,
        color,
        classifiedValueDomain,
        onLayerChange,
        onCategoricalEdit: () => {
          cardinality.onPendingCardinalityUpgrade(undefined);
        },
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
