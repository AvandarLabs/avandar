import { useEffect, useState } from "react";
import { useColumnCardinalities } from "@/clients/queries/ColumnDistinctValues/useColumnCardinalities";
import { MapLayerData } from "@/views/GisApp/layers/MapLayerData/MapLayerData";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { needsCategoricalAutoPopulate } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";
import { getCategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalLayerColumns/getCategoricalLayerColumns";
import { getDefaultCategoricalColumn } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getDefaultCategoricalColumn/getDefaultCategoricalColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { PendingCardinalityUpgrade } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationColorModeSelect";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";

/** State returned by {@link useClassificationCardinalityController}. */
export type ClassificationCardinalityController = Readonly<{
  cardinalityCounts: ReadonlyMap<QueryColumn.Id, number> | undefined;
  isCardinalitySettled: boolean;
  isAwaitingDefaultColumn: boolean;
  onPendingCardinalityUpgrade: (
    pending: PendingCardinalityUpgrade | undefined,
  ) => void;
}>;

type PendingUpgradeOptions = Readonly<{
  layer: MapLayer.T;
  isPlacesLayer: boolean;
  hasReadyFilters: boolean;
  cardinalityData: ReadonlyMap<QueryColumn.Id, number> | undefined;
  isCardinalitySuccess: boolean;
  isCardinalityError: boolean;
  pendingUpgrade: PendingCardinalityUpgrade | undefined;
  clearPendingUpgrade: (value: undefined) => void;
  onLayerChange: LayerChangeHandler;
}>;

type LegacyRebindOptions = Readonly<{
  layer: MapLayer.T;
  isPlacesLayer: boolean;
  needsLegacyRebind: boolean;
  hasReadyFilters: boolean;
  cardinalityData: ReadonlyMap<QueryColumn.Id, number> | undefined;
  isCardinalitySettled: boolean;
  onLayerChange: LayerChangeHandler;
}>;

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
    current.symbology.color.value.column !== initialColumnId
  ) {
    return current;
  }
  return MapLayerUpdates.withCategoryColumn({
    layer: current,
    column: settledColumn,
  });
}

function _needsLegacyIneligibleRebind(
  options: Readonly<{
    layer: MapLayer.T;
    eligibleColumns: readonly QueryColumn.T[];
  }>,
): boolean {
  const { layer, eligibleColumns } = options;
  if (
    eligibleColumns.length === 0 ||
    layer.symbology.type === "heatmap" ||
    layer.symbology.color.type !== "categorical" ||
    layer.symbology.color.value.type !== "queryColumn" ||
    !needsCategoricalAutoPopulate(layer.symbology.color.categories)
  ) {
    return false;
  }
  const columnId = layer.symbology.color.value.column;
  const isPresentInLayer = [
    ...layer.source.queryColumns,
    ...(layer.source.sourceColumns ?? []),
  ].some((column) => {
    return column.id === columnId;
  });
  return (
    isPresentInLayer &&
    !eligibleColumns.some((column) => {
      return column.id === columnId;
    })
  );
}

function _settlePendingUpgrade(options: PendingUpgradeOptions): void {
  const { layer, isPlacesLayer, pendingUpgrade, clearPendingUpgrade } = options;
  if (
    !pendingUpgrade ||
    pendingUpgrade.layerId !== layer.id ||
    !options.hasReadyFilters
  ) {
    return;
  }
  if (options.isCardinalityError) {
    clearPendingUpgrade(undefined);
    return;
  }
  if (!options.isCardinalitySuccess || !options.cardinalityData) {
    return;
  }
  clearPendingUpgrade(undefined);
  const settledColumn = getDefaultCategoricalColumn({
    columns: getCategoricalLayerColumns(layer, { isPlacesLayer }),
    countsByColumnId: options.cardinalityData,
  });
  if (!settledColumn || settledColumn.id === pendingUpgrade.initialColumnId) {
    return;
  }
  options.onLayerChange((current) => {
    return _applySettledUpgrade({
      current,
      initialColumnId: pendingUpgrade.initialColumnId,
      settledColumn,
    });
  });
}

function usePendingCardinalityUpgrade(options: PendingUpgradeOptions): void {
  useEffect(() => {
    _settlePendingUpgrade(options);
  }, [options]);
}

function useLegacyIneligibleRebind(options: LegacyRebindOptions): void {
  const {
    layer,
    isPlacesLayer,
    needsLegacyRebind,
    hasReadyFilters,
    cardinalityData,
    isCardinalitySettled,
    onLayerChange,
  } = options;
  useEffect(() => {
    if (!needsLegacyRebind || !hasReadyFilters || !isCardinalitySettled) {
      return;
    }
    const fallbackColumn = getDefaultCategoricalColumn({
      columns: getCategoricalLayerColumns(layer, { isPlacesLayer }),
      countsByColumnId: cardinalityData,
    });
    if (!fallbackColumn) {
      return;
    }
    onLayerChange((current) => {
      const eligible = getCategoricalLayerColumns(current, {
        isPlacesLayer,
      }).allColumns;
      return _needsLegacyIneligibleRebind({
        layer: current,
        eligibleColumns: eligible,
      })
        ? MapLayerUpdates.withCategoryColumn({
            layer: current,
            column: fallbackColumn,
          })
        : current;
    });
  }, [
    cardinalityData,
    hasReadyFilters,
    isCardinalitySettled,
    isPlacesLayer,
    layer,
    needsLegacyRebind,
    onLayerChange,
  ]);
}

function usePrefetchedCardinalities(
  options: Readonly<{
    layer: MapLayer.T;
    isPlacesLayer: boolean;
    shouldFetch: boolean;
  }>,
) {
  const { layer, isPlacesLayer, shouldFetch } = options;
  const categoricalColumns = getCategoricalLayerColumns(layer, {
    isPlacesLayer,
  });
  const candidatePool =
    categoricalColumns.textColumns.length > 0
      ? categoricalColumns.textColumns
      : categoricalColumns.otherColumns;
  const hasActiveFilters = layer.source.filters.rules.length > 0;
  const hasReadyFilters = MapLayerData.hasReadySourceFilters({
    layer,
    stack: [layer],
  });
  const query = useColumnCardinalities({
    dataSource: layer.source.dataSource,
    columns: candidatePool,
    filters: hasActiveFilters ? layer.source.filters : undefined,
    sourceColumns:
      hasActiveFilters && hasReadyFilters
        ? layer.source.sourceColumns
        : undefined,
    hasPendingFilters: hasActiveFilters && !hasReadyFilters,
    enabled: shouldFetch && candidatePool.length > 0 && hasReadyFilters,
  });
  return { query, hasReadyFilters };
}

function _getCardinalityFlags(
  options: Readonly<{
    layer: MapLayer.T;
    isPlacesLayer: boolean;
    pendingUpgrade: PendingCardinalityUpgrade | undefined;
  }>,
): {
  needsLegacyRebind: boolean;
  isPendingForLayer: boolean;
  shouldFetch: boolean;
} {
  const { layer, isPlacesLayer, pendingUpgrade } = options;
  const eligibleColumns = getCategoricalLayerColumns(layer, {
    isPlacesLayer,
  }).allColumns;
  const needsLegacyRebind = _needsLegacyIneligibleRebind({
    layer,
    eligibleColumns,
  });
  const isPendingForLayer = pendingUpgrade?.layerId === layer.id;
  const shouldFetch =
    layer.symbology.type === "heatmap" ||
    layer.symbology.color.type !== "categorical" ||
    isPendingForLayer ||
    needsLegacyRebind;
  return { needsLegacyRebind, isPendingForLayer, shouldFetch };
}

/**
 * Coordinates cardinality prefetching, pending default-column upgrades when
 * switching into categorical mode, and safe rebinding of legacy layers whose
 * empty placeholders point to an ineligible column.
 */
export function useClassificationCardinalityController(
  options: Readonly<{
    layer: MapLayer.T;
    isPlacesLayer: boolean;
    onLayerChange: LayerChangeHandler;
  }>,
): ClassificationCardinalityController {
  const { layer, isPlacesLayer, onLayerChange } = options;
  const [pendingUpgrade, setPendingUpgrade] = useState<
    PendingCardinalityUpgrade | undefined
  >(undefined);
  const { needsLegacyRebind, isPendingForLayer, shouldFetch } =
    _getCardinalityFlags({ layer, isPlacesLayer, pendingUpgrade });
  const { query, hasReadyFilters } = usePrefetchedCardinalities({
    layer,
    isPlacesLayer,
    shouldFetch,
  });
  usePendingCardinalityUpgrade({
    layer,
    isPlacesLayer,
    hasReadyFilters,
    cardinalityData: query.data,
    isCardinalitySuccess: query.isSuccess,
    isCardinalityError: query.isError,
    pendingUpgrade,
    clearPendingUpgrade: setPendingUpgrade,
    onLayerChange,
  });
  useLegacyIneligibleRebind({
    layer,
    isPlacesLayer,
    needsLegacyRebind,
    hasReadyFilters,
    cardinalityData: query.data,
    isCardinalitySettled: query.isSuccess || query.isError,
    onLayerChange,
  });
  return {
    cardinalityCounts: query.data,
    isCardinalitySettled: query.isSuccess && hasReadyFilters,
    isAwaitingDefaultColumn: isPendingForLayer || needsLegacyRebind,
    onPendingCardinalityUpgrade: setPendingUpgrade,
  };
}
