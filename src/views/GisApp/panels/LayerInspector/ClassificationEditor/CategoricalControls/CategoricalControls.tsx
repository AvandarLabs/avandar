import { Trans } from "@lingui/react/macro";
import { useEffect } from "react";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { useColumnDistinctValues } from "@/clients/queries/ColumnDistinctValues/useColumnDistinctValues";
import { CategoricalPalettes } from "@/views/GisApp/layers/CategoricalPalettes/CategoricalPalettes";
import { MapLayerData } from "@/views/GisApp/layers/MapLayerData/MapLayerData";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { CategoricalClassList } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList/CategoricalClassList";
import { CategoricalColumnSelect } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalColumnSelect";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalControls.module.css";
import {
  findActiveCategoricalColumn,
  needsCategoricalAutoPopulate,
  makeFiltersKeyFromLayer,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";
import {
  getCategoricalEditorCounts,
  getUncountedCategoryValues,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalEditorCountsHelpers/categoricalEditorCountsHelpers";
import { CategoricalQueryError } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalQueryError/CategoricalQueryError";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";
import type { UseColumnDistinctValuesOptions } from "@/clients/queries/ColumnDistinctValues/useColumnDistinctValues";
import type { CategoricalColor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  isPlacesLayer?: boolean;
  isAwaitingDefaultColumn?: boolean;
  /** Undefined until the layer's data shows whether points are aggregated. */
  isAggregated?: boolean;
  /** Saves a column picked for the categories. */
  onColumnChange: (column: QueryColumn.T) => void;
  onLayerChange: LayerChangeHandler;
};

type LayerDistinctValuesOptions = Readonly<{
  layer: MapLayer.T;
  color: CategoricalColor | undefined;
  activeColumn: QueryColumn.T | undefined;
  isAwaitingDefaultColumn: boolean;
  isAggregated: boolean | undefined;
}>;

type LayerDistinctValuesState = Readonly<{
  distinctQuery: ReturnType<typeof useColumnDistinctValues>;
  uncountedValuesData: ColumnDistinctValuesResult | undefined;
  filtersKey: string;
  hasReadyFilters: boolean;
}>;

type AutoPopulateOptions = Readonly<{
  color: CategoricalColor | undefined;
  activeColumn: QueryColumn.T | undefined;
  filtersKey: string;
  hasReadyFilters: boolean;
  isAwaitingDefaultColumn: boolean;
  distinctData: ColumnDistinctValuesResult | undefined;
  isSuccess: boolean;
  fetchStatus: "fetching" | "paused" | "idle" | undefined;
  onLayerChange: LayerChangeHandler;
}>;

type UnpopulatedStateOptions = Readonly<{
  color: CategoricalColor;
  activeColumn: QueryColumn.T | undefined;
  hasReadyFilters: boolean;
  isAwaitingDefaultColumn: boolean;
  distinctQuery: ReturnType<typeof useColumnDistinctValues>;
}>;

type RenderBodyOptions = Readonly<{
  color: CategoricalColor;
  activeColumn: QueryColumn.T | undefined;
  hasReadyFilters: boolean;
  isAwaitingDefaultColumn: boolean;
  isAggregated: boolean | undefined;
  isUnpopulated: boolean;
  distinctQuery: ReturnType<typeof useColumnDistinctValues>;
  uncountedValuesData: ColumnDistinctValuesResult | undefined;
  legendEntries: readonly MapLayer.LegendEntry[];
  onLayerChange: LayerChangeHandler;
}>;

function _canCommitAutoPopulate(options: AutoPopulateOptions): boolean {
  const isSettled =
    options.fetchStatus === undefined || options.fetchStatus === "idle";
  return Boolean(
    options.color &&
    options.activeColumn &&
    options.hasReadyFilters &&
    !options.isAwaitingDefaultColumn &&
    options.isSuccess &&
    isSettled &&
    options.distinctData &&
    options.distinctData.values.length > 0 &&
    needsCategoricalAutoPopulate(options.color.categories),
  );
}

function useAutoPopulateCategories(options: AutoPopulateOptions): void {
  const { activeColumn, filtersKey, distinctData, onLayerChange } = options;
  const canCommit = _canCommitAutoPopulate(options);
  useEffect(
    function populateCategoriesFromDistinctValues() {
      if (!canCommit || !activeColumn || !distinctData) {
        return;
      }
      const populatedCategories =
        CategoricalPalettes.makeCategoriesFromDistinctValues(
          distinctData.values,
        );
      onLayerChange((currentLayer) => {
        if (
          currentLayer.symbology.type === "heatmap" ||
          currentLayer.symbology.color.type !== "categorical" ||
          currentLayer.symbology.color.value.type !== "queryColumn" ||
          currentLayer.symbology.color.value.column !== activeColumn.id ||
          makeFiltersKeyFromLayer(currentLayer) !== filtersKey ||
          !needsCategoricalAutoPopulate(currentLayer.symbology.color.categories)
        ) {
          return currentLayer;
        }
        return MapLayerUpdates.withCategories({
          layer: currentLayer,
          categories: populatedCategories,
        });
      });
    },
    [activeColumn, canCommit, distinctData, filtersKey, onLayerChange],
  );
}

/** The column and filter options both distinct-values queries share. */
type DistinctValuesQueryOptions = Pick<
  UseColumnDistinctValuesOptions,
  "dataSource" | "column" | "filters" | "sourceColumns" | "hasPendingFilters"
>;

/**
 * Builds the column and filter options that `useLayerDistinctValues` passes to
 * both of its queries.
 */
function _createDistinctValuesQueryOptions(
  options: Readonly<{
    layer: MapLayer.T;
    activeColumn: QueryColumn.T | undefined;
    hasReadyFilters: boolean;
  }>,
): DistinctValuesQueryOptions {
  const { layer, activeColumn, hasReadyFilters } = options;
  const hasActiveFilters = layer.source.filters.rules.length > 0;
  return {
    dataSource: layer.source.dataSource,
    column: activeColumn,
    filters: hasActiveFilters ? layer.source.filters : undefined,
    sourceColumns:
      hasActiveFilters && hasReadyFilters
        ? layer.source.sourceColumns
        : undefined,
    hasPendingFilters: hasActiveFilters && !hasReadyFilters,
  };
}

/**
 * Loads the active column's top values. On an aggregated layer it also counts
 * the saved categories outside them, which no legend entry counts in rows.
 */
function useLayerDistinctValues(
  options: LayerDistinctValuesOptions,
): LayerDistinctValuesState {
  const { layer, color, activeColumn } = options;
  const hasReadyFilters = MapLayerData.hasReadySourceFilters({
    layer,
    stack: [layer],
  });
  const isEnabled =
    activeColumn !== undefined &&
    hasReadyFilters &&
    !options.isAwaitingDefaultColumn;
  const queryOptions = _createDistinctValuesQueryOptions({
    layer,
    activeColumn,
    hasReadyFilters,
  });
  const distinctQuery = useColumnDistinctValues({
    ...queryOptions,
    limit: MapLayer.defaultMaxCategoricalClasses,
    enabled: isEnabled,
  });
  const uncountedValues =
    color && options.isAggregated
      ? getUncountedCategoryValues({ color, distinctData: distinctQuery.data })
      : [];
  const uncountedValuesQuery = useColumnDistinctValues({
    ...queryOptions,
    limit: uncountedValues.length,
    values: uncountedValues,
    enabled: isEnabled && uncountedValues.length > 0,
  });
  return {
    distinctQuery,
    uncountedValuesData:
      uncountedValues.length > 0 ? uncountedValuesQuery.data : undefined,
    filtersKey: makeFiltersKeyFromLayer(layer),
    hasReadyFilters,
  };
}

function _renderUnpopulatedState(
  options: UnpopulatedStateOptions,
): ReactNode | undefined {
  const { color, activeColumn, hasReadyFilters, isAwaitingDefaultColumn } =
    options;
  const { distinctQuery } = options;
  if (color.value.type === "areaAggregation") {
    return undefined;
  }
  const isFetching =
    isAwaitingDefaultColumn ||
    (activeColumn !== undefined &&
      (!hasReadyFilters || distinctQuery.fetchStatus !== "idle"));
  if (isFetching) {
    return (
      <p className={css.categoricalCaption}>
        <Trans>Loading categories...</Trans>
      </p>
    );
  }
  if (activeColumn === undefined) {
    return (
      <p className={css.categoricalCaption}>
        <Trans>Select a column to classify categories.</Trans>
      </p>
    );
  }
  if (distinctQuery.isError) {
    return (
      <CategoricalQueryError
        onRetry={() => {
          void distinctQuery.refetch();
        }}
      />
    );
  }
  if (distinctQuery.isSuccess && distinctQuery.data.values.length === 0) {
    return (
      <p className={css.categoricalCaption}>
        <Trans>No values found in this column.</Trans>
      </p>
    );
  }
  return undefined;
}

function _renderCategoricalControlsBody(options: RenderBodyOptions): ReactNode {
  if (options.isUnpopulated) {
    const stateNode = _renderUnpopulatedState(options);
    if (stateNode) {
      return stateNode;
    }
  }
  const { categoryCounts, otherCount } = getCategoricalEditorCounts({
    color: options.color,
    legendEntries: options.legendEntries,
    distinctData: options.distinctQuery.data,
    uncountedValuesData: options.uncountedValuesData,
    isAggregated: options.isAggregated,
  });
  return (
    <CategoricalClassList
      color={options.color}
      categoryCounts={categoryCounts}
      otherCount={otherCount}
      totalDistinctCount={options.distinctQuery.data?.totalDistinctCount}
      onLayerChange={options.onLayerChange}
    />
  );
}

function _getCategoricalColor(layer: MapLayer.T): CategoricalColor | undefined {
  return layer.symbology.type !== "heatmap" &&
    layer.symbology.color.type === "categorical"
    ? layer.symbology.color
    : undefined;
}

type ControlsDataOptions = Readonly<{
  layer: MapLayer.T;
  isPlacesLayer: boolean;
  isAwaitingDefaultColumn: boolean;
  isAggregated: boolean | undefined;
  onLayerChange: LayerChangeHandler;
}>;

function useCategoricalControlsData(options: ControlsDataOptions) {
  const { layer, isPlacesLayer, isAwaitingDefaultColumn } = options;
  const color = _getCategoricalColor(layer);
  const activeColumn = color
    ? findActiveCategoricalColumn({ layer, color, isPlacesLayer })
    : undefined;
  const { distinctQuery, uncountedValuesData, filtersKey, hasReadyFilters } =
    useLayerDistinctValues({
      layer,
      color,
      activeColumn,
      isAwaitingDefaultColumn,
      isAggregated: options.isAggregated,
    });
  useAutoPopulateCategories({
    color,
    activeColumn,
    filtersKey,
    hasReadyFilters,
    isAwaitingDefaultColumn,
    distinctData: distinctQuery.data,
    isSuccess: distinctQuery.isSuccess,
    fetchStatus: distinctQuery.fetchStatus,
    onLayerChange: options.onLayerChange,
  });
  return {
    color,
    activeColumn,
    distinctQuery,
    uncountedValuesData,
    hasReadyFilters,
  };
}

/**
 * Controls for categorical color classification: column picker, auto-populated
 * top distinct values with qualitative palette colors, and inline label/color
 * editing.
 *
 * Rendered by `ClassificationEditor` when the layer uses categorical color.
 */
export function CategoricalControls({
  layer,
  isPlacesLayer = false,
  isAwaitingDefaultColumn = false,
  isAggregated,
  onColumnChange,
  onLayerChange,
}: Readonly<Props>): ReactNode {
  const state = useCategoricalControlsData({
    layer,
    isPlacesLayer,
    isAwaitingDefaultColumn,
    isAggregated,
    onLayerChange,
  });
  if (!state.color) {
    return null;
  }
  const body = _renderCategoricalControlsBody({
    color: state.color,
    activeColumn: state.activeColumn,
    hasReadyFilters: state.hasReadyFilters,
    isAwaitingDefaultColumn,
    isAggregated,
    isUnpopulated: needsCategoricalAutoPopulate(state.color.categories),
    distinctQuery: state.distinctQuery,
    uncountedValuesData: state.uncountedValuesData,
    legendEntries: layer.legend.entries,
    onLayerChange,
  });
  return (
    <>
      {state.color.value.type === "queryColumn" ? (
        <CategoricalColumnSelect
          layer={layer}
          selectedColumnId={state.color.value.column}
          isPlacesLayer={isPlacesLayer}
          onColumnChange={onColumnChange}
        />
      ) : null}
      {body}
    </>
  );
}
