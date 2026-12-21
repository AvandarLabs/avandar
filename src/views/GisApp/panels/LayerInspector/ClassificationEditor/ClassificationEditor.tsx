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
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  /** Lowest and highest classified value, from the layer's view state. */
  classifiedValueDomain?: readonly [number, number];
  onLayerChange: LayerChangeHandler;
  onBack: () => void;
};

function _getManualBreaks({
  layer,
  color,
}: Readonly<{ layer: MapLayer.T; color: MapLayer.Color }>): number[] {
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

function _usePendingCardinalityUpgrade(
  options: Readonly<{
    layer: MapLayer.T;
    cardinalityData: ReadonlyMap<QueryColumn.Id, number> | undefined;
    isCardinalitySuccess: boolean;
    pendingUpgradeRef: React.MutableRefObject<
      PendingCardinalityUpgrade | undefined
    >;
    onLayerChange: LayerChangeHandler;
  }>,
): void {
  const {
    layer,
    cardinalityData,
    isCardinalitySuccess,
    pendingUpgradeRef,
    onLayerChange,
  } = options;

  useEffect(() => {
    const pending = pendingUpgradeRef.current;
    if (!pending || !isCardinalitySuccess || !cardinalityData) {
      return;
    }
    if (pending.layerId !== layer.id) {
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
      if (
        current.symbology.type === "heatmap" ||
        current.symbology.color.type !== "categorical" ||
        current.symbology.color.value.type !== "queryColumn" ||
        current.symbology.color.value.column !== pending.initialColumnId ||
        current.symbology.color.categories.length > 0
      ) {
        return current;
      }
      return MapLayerUpdates.withCategoryColumn({
        layer: current,
        column: settledColumn,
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

/** Focused editor for layer color classification and normalization. */
export function ClassificationEditor({
  layer,
  classifiedValueDomain,
  onLayerChange,
  onBack,
}: Props): ReactNode {
  const pendingUpgradeRef = useRef<PendingCardinalityUpgrade | undefined>(
    undefined,
  );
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
  const cardinalityQuery = useColumnCardinalities({
    dataSource: layer.source.dataSource,
    columns: candidatePool,
    filters: hasActiveFilters && hasReadyFilters ? layer.source.filters : undefined,
    sourceColumns:
      hasActiveFilters && hasReadyFilters ? layer.source.sourceColumns : undefined,
    enabled: candidatePool.length > 0 && hasReadyFilters,
  });
  _usePendingCardinalityUpgrade({
    layer,
    cardinalityData: cardinalityQuery.data,
    isCardinalitySuccess: cardinalityQuery.isSuccess,
    pendingUpgradeRef,
    onLayerChange,
  });

  const { symbology } = layer;
  if (symbology.type === "heatmap") {
    return null;
  }
  const { color } = symbology;
  return (
    <div className={css.classificationEditor}>
      <ClassificationEditorHeader onBack={onBack} />
      <ClassificationColorModeSelect
        layer={layer}
        colorType={color.type}
        cardinalityCounts={cardinalityQuery.data}
        isCardinalitySettled={cardinalityQuery.isSuccess}
        onPendingCardinalityUpgrade={(pending) => {
          pendingUpgradeRef.current = pending;
        }}
        onLayerChange={onLayerChange}
      />
      {color.type === "graduated" ? (
        <GraduatedControls
          layer={layer}
          color={color}
          manualBreaks={_getManualBreaks({ layer, color })}
          classifiedValueDomain={classifiedValueDomain}
          onLayerChange={onLayerChange}
        />
      ) : color.type === "categorical" ? (
        <CategoricalControls
          layer={layer}
          onLayerChange={onLayerChange}
          onUserEdit={() => {
            pendingUpgradeRef.current = undefined;
          }}
        />
      ) : null}
      <NoDataControls layer={layer} onLayerChange={onLayerChange} />
      {color.type !== "single" ? (
        <ClassificationHistogram
          entries={layer.legend.entries}
          isCategorical={color.type === "categorical"}
        />
      ) : null}
    </div>
  );
}
