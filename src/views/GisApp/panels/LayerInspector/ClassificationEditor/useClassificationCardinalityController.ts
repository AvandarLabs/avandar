import { propEq } from "@avandar/utils";
import { useEffect } from "react";
import { useColumnCardinalities } from "@/clients/queries/ColumnDistinctValues/useColumnCardinalities/useColumnCardinalities";
import { MapLayerData } from "@/views/GisApp/layers/MapLayerData/MapLayerData";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { needsCategoricalAutoPopulate } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";
import { getCategoricalColumnsFromLayer } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalColumnsFromLayer/getCategoricalColumnsFromLayer";
import { getDefaultCategoricalColumn } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getDefaultCategoricalColumn/getDefaultCategoricalColumn";
import { withProvisionalCategories } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useProvisionalCategories/provisionalCategoriesHelpers";
import { useProvisionalCategories } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useProvisionalCategories/useProvisionalCategories";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ProvisionalCategories } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useProvisionalCategories/provisionalCategoriesHelpers";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";

/**
 * Whether a layer reads a places dataset, whose `place_id` stays private.
 * `unknown` means it may: the editor hides `place_id` as if it did, but does
 * not change what the layer already saved.
 */
export type EditorPlacesStatus = "places" | "notPlaces" | "unknown";

/** Column counts, once they can choose a default category column. */
export type SettledCardinality = Readonly<{
  /** True once counts for the current filters loaded, or failed to. */
  isSettled: boolean;
  /** Undefined until settled, and after a failure. */
  counts: ReadonlyMap<QueryColumn.Id, number> | undefined;
}>;

/** State returned by {@link useClassificationCardinalityController}. */
export type ClassificationCardinalityController = Readonly<{
  cardinality: SettledCardinality;
  isAwaitingDefaultColumn: boolean;
  /** The layer as the editor shows it, with any unconfirmed switch. */
  displayedLayer: MapLayer.T;
  onProvisionalCategoriesChange: (
    provisional: ProvisionalCategories | undefined,
  ) => void;
  onCategoryColumnChange: (column: QueryColumn.T) => void;
  onDisplayedLayerChange: LayerChangeHandler;
}>;

type ControllerOptions = Readonly<{
  layer: MapLayer.T;
  placesStatus: EditorPlacesStatus;
  onLayerChange: LayerChangeHandler;
}>;

type DefaultColumnOptions = ControllerOptions &
  Readonly<{ cardinality: SettledCardinality }>;

/**
 * Whether an unpopulated categorical layer is bound to a column it may not
 * use. A `place_id` binding counts only once the layer is known to be a
 * places layer, so an ordinary dataset's own `place_id` is left alone.
 */
function _needsLegacyIneligibleRebind(
  options: Pick<ControllerOptions, "layer" | "placesStatus">,
): boolean {
  const { layer, placesStatus } = options;
  if (
    layer.symbology.type === "heatmap" ||
    layer.symbology.color.type !== "categorical" ||
    layer.symbology.color.value.type !== "queryColumn" ||
    !needsCategoricalAutoPopulate(layer.symbology.color.categories)
  ) {
    return false;
  }
  const columnId = layer.symbology.color.value.column;
  const eligibleColumns = getCategoricalColumnsFromLayer(layer, {
    isPlacesLayer: placesStatus === "places",
  }).allColumns;
  return (
    eligibleColumns.length > 0 &&
    !eligibleColumns.some(propEq("id", columnId)) &&
    [...layer.source.queryColumns, ...(layer.source.sourceColumns ?? [])].some(
      propEq("id", columnId),
    )
  );
}

function _getDefaultColumn(
  options: DefaultColumnOptions,
): QueryColumn.T | undefined {
  const { layer, placesStatus, cardinality } = options;
  return getDefaultCategoricalColumn({
    columns: getCategoricalColumnsFromLayer(layer, {
      isPlacesLayer: placesStatus !== "notPlaces",
    }),
    countsByColumnId: cardinality.counts,
  });
}

/** Saves a provisional switch with its real default column once settled. */
function useProvisionalCategoriesCommit(
  options: DefaultColumnOptions &
    Readonly<{
      provisional: ProvisionalCategories | undefined;
      onProvisionalChange: (value: undefined) => void;
    }>,
): void {
  const { provisional, onProvisionalChange, onLayerChange } = options;
  const canCommit = provisional !== undefined && options.cardinality.isSettled;
  const column = canCommit ? _getDefaultColumn(options) : undefined;
  useEffect(
    function commitProvisionalCategories() {
      if (!canCommit) {
        return;
      }
      onProvisionalChange(undefined);
      if (column) {
        onLayerChange((currentLayer) => {
          return withProvisionalCategories({
            layer: currentLayer,
            provisional: { ...provisional, column },
          });
        });
      }
    },
    [canCommit, column, onLayerChange, onProvisionalChange, provisional],
  );
}

function useLegacyIneligibleRebind(
  options: DefaultColumnOptions & Readonly<{ needsLegacyRebind: boolean }>,
): void {
  const { placesStatus, onLayerChange } = options;
  const column =
    options.needsLegacyRebind && options.cardinality.isSettled
      ? _getDefaultColumn(options)
      : undefined;
  useEffect(
    function rebindIneligibleCategoryColumn() {
      if (!column) {
        return;
      }
      onLayerChange((currentLayer) => {
        return _needsLegacyIneligibleRebind({
          layer: currentLayer,
          placesStatus,
        })
          ? MapLayerUpdates.withCategoryColumn({ layer: currentLayer, column })
          : currentLayer;
      });
    },
    [column, onLayerChange, placesStatus],
  );
}

/**
 * Counts the layer's candidate columns. A result being refetched is not
 * settled: its counts may describe rows that no longer exist.
 */
function useSettledCardinality(
  options: Readonly<{
    layer: MapLayer.T;
    isPlacesLayer: boolean;
    shouldFetch: boolean;
  }>,
): SettledCardinality {
  const { layer, isPlacesLayer, shouldFetch } = options;
  const { textColumns, otherColumns } = getCategoricalColumnsFromLayer(layer, {
    isPlacesLayer,
  });
  const candidatePool = textColumns.length > 0 ? textColumns : otherColumns;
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
  const isSettled =
    hasReadyFilters &&
    query.fetchStatus === "idle" &&
    (query.isSuccess || query.isError);
  return {
    isSettled,
    counts: isSettled && query.isSuccess ? query.data : undefined,
  };
}

/**
 * Chooses the default category column for `ClassificationEditor`: it counts
 * the candidate columns ahead of a switch to categorical color, holds a
 * switch made before the counts are known, and rebinds an unpopulated layer
 * whose saved column is not eligible.
 */
export function useClassificationCardinalityController(
  options: ControllerOptions,
): ClassificationCardinalityController {
  const { layer, placesStatus, onLayerChange } = options;
  const provisionalState = useProvisionalCategories({ layer, onLayerChange });
  const { provisionalCategories, setProvisionalCategories } = provisionalState;
  const needsLegacyRebind = _needsLegacyIneligibleRebind({
    layer,
    placesStatus,
  });
  const cardinality = useSettledCardinality({
    layer,
    isPlacesLayer: placesStatus !== "notPlaces",
    shouldFetch:
      layer.symbology.type === "heatmap" ||
      layer.symbology.color.type !== "categorical" ||
      needsLegacyRebind,
  });
  useProvisionalCategoriesCommit({
    ...options,
    cardinality,
    provisional: provisionalCategories,
    onProvisionalChange: setProvisionalCategories,
  });
  useLegacyIneligibleRebind({ ...options, cardinality, needsLegacyRebind });
  return {
    cardinality,
    isAwaitingDefaultColumn:
      provisionalCategories !== undefined || needsLegacyRebind,
    displayedLayer: provisionalState.displayedLayer,
    onProvisionalCategoriesChange: setProvisionalCategories,
    onCategoryColumnChange: provisionalState.onCategoryColumnChange,
    onDisplayedLayerChange: provisionalState.onDisplayedLayerChange,
  };
}
