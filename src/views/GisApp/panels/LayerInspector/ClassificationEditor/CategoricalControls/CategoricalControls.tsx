import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { useEffect } from "react";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { useColumnDistinctValues } from "@/clients/queries/ColumnDistinctValues/useColumnDistinctValues";
import { CategoricalPalettes } from "@/views/GisApp/layers/CategoricalPalettes/CategoricalPalettes";
import { MapLayerData } from "@/views/GisApp/layers/MapLayerData/MapLayerData";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { CategoricalClassList } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList";
import { CategoricalColumnSelect } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalColumnSelect";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalControls.module.css";
import {
  findActiveCategoricalColumn,
  getCategoricalEditorCounts,
  needsCategoricalAutoPopulate,
  serializeLayerFiltersKey,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";
import type { CategoricalColor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  isPlacesLayer?: boolean;
  isAwaitingDefaultColumn?: boolean;
  isAggregated?: boolean;
  onLayerChange: LayerChangeHandler;
  onUserEdit?: () => void;
};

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
  isAggregated: boolean;
  isUnpopulated: boolean;
  distinctQuery: ReturnType<typeof useColumnDistinctValues>;
  legendEntries: readonly MapLayer.LegendEntry[];
  onLayerChange: LayerChangeHandler;
  onUserEdit?: () => void;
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
  useEffect(() => {
    if (!canCommit || !activeColumn || !distinctData) {
      return;
    }
    const populatedCategories =
      CategoricalPalettes.makeCategoriesFromDistinctValues(distinctData.values);
    onLayerChange((current) => {
      if (
        current.symbology.type === "heatmap" ||
        current.symbology.color.type !== "categorical" ||
        current.symbology.color.value.type !== "queryColumn" ||
        current.symbology.color.value.column !== activeColumn.id ||
        serializeLayerFiltersKey(current) !== filtersKey ||
        !needsCategoricalAutoPopulate(current.symbology.color.categories)
      ) {
        return current;
      }
      return MapLayerUpdates.withCategories({
        layer: current,
        categories: populatedCategories,
      });
    });
  }, [activeColumn, canCommit, distinctData, filtersKey, onLayerChange]);
}

function useLayerDistinctValues(
  options: Readonly<{
    layer: MapLayer.T;
    activeColumn: QueryColumn.T | undefined;
    isAwaitingDefaultColumn: boolean;
  }>,
) {
  const { layer, activeColumn, isAwaitingDefaultColumn } = options;
  const hasActiveFilters = layer.source.filters.rules.length > 0;
  const hasReadyFilters = MapLayerData.hasReadySourceFilters({
    layer,
    stack: [layer],
  });
  const distinctQuery = useColumnDistinctValues({
    dataSource: layer.source.dataSource,
    column: activeColumn,
    limit: MapLayer.defaultMaxCategoricalClasses,
    filters: hasActiveFilters ? layer.source.filters : undefined,
    sourceColumns:
      hasActiveFilters && hasReadyFilters
        ? layer.source.sourceColumns
        : undefined,
    hasPendingFilters: hasActiveFilters && !hasReadyFilters,
    enabled:
      activeColumn !== undefined &&
      hasReadyFilters &&
      !isAwaitingDefaultColumn,
  });
  return {
    distinctQuery,
    filtersKey: serializeLayerFiltersKey(layer),
    hasReadyFilters,
  };
}

function _renderQueryErrorState(
  distinctQuery: ReturnType<typeof useColumnDistinctValues>,
): ReactNode {
  return (
    <div className={css.categoricalErrorRow}>
      <p className={css.categoricalCaption}>
        <Trans>Could not load category values.</Trans>
      </p>
      <Button
        size="compact-xs"
        variant="subtle"
        onClick={() => {
          void distinctQuery.refetch();
        }}
      >
        <Trans>Retry</Trans>
      </Button>
    </div>
  );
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
      (!hasReadyFilters ||
        distinctQuery.isLoading ||
        (distinctQuery.isPending && distinctQuery.fetchStatus !== "idle")));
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
    return _renderQueryErrorState(distinctQuery);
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
    isAggregated: options.isAggregated,
  });
  return (
    <CategoricalClassList
      color={options.color}
      categoryCounts={categoryCounts}
      otherCount={otherCount}
      totalDistinctCount={options.distinctQuery.data?.totalDistinctCount}
      onLayerChange={options.onLayerChange}
      onUserEdit={options.onUserEdit}
    />
  );
}

function _getCategoricalColor(layer: MapLayer.T): CategoricalColor | undefined {
  return layer.symbology.type !== "heatmap" &&
    layer.symbology.color.type === "categorical"
    ? layer.symbology.color
    : undefined;
}

function useCategoricalControlsData(props: Readonly<Props>) {
  const { layer, onLayerChange } = props;
  const isPlacesLayer = props.isPlacesLayer ?? false;
  const isAwaitingDefaultColumn = props.isAwaitingDefaultColumn ?? false;
  const color = _getCategoricalColor(layer);
  const activeColumn = color
    ? findActiveCategoricalColumn({ layer, color, isPlacesLayer })
    : undefined;
  const { distinctQuery, filtersKey, hasReadyFilters } = useLayerDistinctValues(
    { layer, activeColumn, isAwaitingDefaultColumn },
  );
  useAutoPopulateCategories({
    color,
    activeColumn,
    filtersKey,
    hasReadyFilters,
    isAwaitingDefaultColumn,
    distinctData: distinctQuery.data,
    isSuccess: distinctQuery.isSuccess,
    fetchStatus: distinctQuery.fetchStatus,
    onLayerChange,
  });
  return {
    color,
    activeColumn,
    distinctQuery,
    hasReadyFilters,
    isPlacesLayer,
    isAwaitingDefaultColumn,
  };
}

/**
 * Controls for categorical color classification: column picker, auto-populated
 * top distinct values with qualitative palette colors, and inline label/color
 * editing.
 *
 * Rendered by `ClassificationEditor` when the layer uses categorical color.
 */
export function CategoricalControls(props: Readonly<Props>): ReactNode {
  const { layer, onLayerChange, onUserEdit } = props;
  const state = useCategoricalControlsData(props);
  if (!state.color) {
    return null;
  }
  const body = _renderCategoricalControlsBody({
    color: state.color,
    activeColumn: state.activeColumn,
    hasReadyFilters: state.hasReadyFilters,
    isAwaitingDefaultColumn: state.isAwaitingDefaultColumn,
    isAggregated: props.isAggregated ?? false,
    isUnpopulated: needsCategoricalAutoPopulate(state.color.categories),
    distinctQuery: state.distinctQuery,
    legendEntries: layer.legend.entries,
    onLayerChange,
    onUserEdit,
  });
  return (
    <>
      {state.color.value.type === "queryColumn" && (
        <CategoricalColumnSelect
          layer={layer}
          selectedColumnId={state.color.value.column}
          isPlacesLayer={state.isPlacesLayer}
          onLayerChange={onLayerChange}
          onManualColumnSelect={onUserEdit}
        />
      )}
      {body}
    </>
  );
}
