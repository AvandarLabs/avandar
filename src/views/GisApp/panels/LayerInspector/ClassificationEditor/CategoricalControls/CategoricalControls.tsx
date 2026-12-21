import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { useEffect, useRef } from "react";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { useColumnDistinctValues } from "@/clients/queries/ColumnDistinctValues/useColumnDistinctValues";
import { CategoricalPalettes } from "@/views/GisApp/layers/CategoricalPalettes/CategoricalPalettes";
import { MapLayerData } from "@/views/GisApp/layers/MapLayerData/MapLayerData";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { CategoricalClassList } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalClassList";
import { CategoricalColumnSelect } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalColumnSelect";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalControls.module.css";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type CategoricalColor = Extract<MapLayer.Color, { type: "categorical" }>;

type Props = {
  layer: MapLayer.T;
  onLayerChange: LayerChangeHandler;
  onUserEdit?: () => void;
};

type AutoPopulateOptions = Readonly<{
  color: CategoricalColor | undefined;
  activeColumn: QueryColumn.T | undefined;
  requestKey: string | undefined;
  distinctData: ColumnDistinctValuesResult | undefined;
  isSuccess: boolean;
  onLayerChange: LayerChangeHandler;
}>;

type RenderBodyOptions = Readonly<{
  color: CategoricalColor;
  isUnpopulated: boolean;
  distinctQuery: ReturnType<typeof useColumnDistinctValues>;
  legendEntries: readonly MapLayer.LegendEntry[];
  onLayerChange: LayerChangeHandler;
  onUserEdit?: () => void;
}>;

function _needsAutoPopulate(
  categories: readonly MapLayer.CategoryColor[],
): boolean {
  return (
    categories.length === 0 ||
    categories.every((category) => {
      return category.value === "" && category.label === "";
    })
  );
}

function _findActiveColumn(
  options: Readonly<{ layer: MapLayer.T; color: CategoricalColor }>,
): QueryColumn.T | undefined {
  const { layer, color } = options;
  if (color.value.type !== "queryColumn") {
    return undefined;
  }
  const columnId = color.value.column;
  const allColumns = [
    ...layer.source.queryColumns,
    ...(layer.source.sourceColumns ?? []),
  ];
  return allColumns.find((column) => {
    return column.id === columnId;
  });
}

function _getCategoryCounts(
  options: Readonly<{
    color: CategoricalColor;
    legendEntries: readonly MapLayer.LegendEntry[];
    distinctData: ColumnDistinctValuesResult | undefined;
  }>,
): {
  categoryCounts: ReadonlyArray<number | undefined>;
  otherCount: number | undefined;
} {
  const { color, legendEntries, distinctData } = options;
  const valueEntries = legendEntries.filter((entry) => {
    return entry.type === "value";
  });
  const expectedLabels = color.categories.map((category) => {
    return category.label.trim() || category.value;
  });
  const isLegendAligned =
    color.categories.length > 0 &&
    valueEntries.length >= color.categories.length &&
    expectedLabels.every((expectedLabel, index) => {
      return valueEntries[index]?.label === expectedLabel;
    });

  if (isLegendAligned) {
    return {
      categoryCounts: color.categories.map((_, index) => {
        return valueEntries[index]?.count;
      }),
      otherCount: valueEntries[color.categories.length]?.count ?? 0,
    };
  }
  const countsByValue = new Map(
    (distinctData?.values ?? []).map((entry) => {
      return [entry.value, entry.count] as const;
    }),
  );
  return {
    categoryCounts: color.categories.map((category) => {
      return countsByValue.get(category.value);
    }),
    otherCount: undefined,
  };
}

function useAutoPopulateCategories(options: AutoPopulateOptions): void {
  const {
    color,
    activeColumn,
    requestKey,
    distinctData,
    isSuccess,
    onLayerChange,
  } = options;
  const appliedRequestKeyRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (
      !color ||
      !activeColumn ||
      !requestKey ||
      !isSuccess ||
      !distinctData ||
      !_needsAutoPopulate(color.categories) ||
      appliedRequestKeyRef.current === requestKey
    ) {
      return;
    }
    appliedRequestKeyRef.current = requestKey;
    const populatedCategories =
      CategoricalPalettes.makeCategoriesFromDistinctValues(distinctData.values);
    onLayerChange((current) => {
      if (
        current.symbology.type === "heatmap" ||
        current.symbology.color.type !== "categorical" ||
        current.symbology.color.value.type !== "queryColumn" ||
        current.symbology.color.value.column !== activeColumn.id ||
        !_needsAutoPopulate(current.symbology.color.categories)
      ) {
        return current;
      }
      return MapLayerUpdates.withCategories({
        layer: current,
        categories: populatedCategories,
      });
    });
  }, [activeColumn, color, distinctData, isSuccess, onLayerChange, requestKey]);
}

function useLayerDistinctValues(
  options: Readonly<{
    layer: MapLayer.T;
    activeColumn: QueryColumn.T | undefined;
  }>,
) {
  const { layer, activeColumn } = options;
  const hasActiveFilters = layer.source.filters.rules.length > 0;
  const hasReadyFilters = MapLayerData.hasReadySourceFilters({
    layer,
    stack: [layer],
  });
  const useFilters = hasActiveFilters && hasReadyFilters;
  const filtersKey = hasActiveFilters
    ? JSON.stringify(layer.source.filters)
    : "";
  const requestKey = activeColumn
    ? `${layer.id}:${activeColumn.id}:${filtersKey}`
    : undefined;
  const distinctQuery = useColumnDistinctValues({
    dataSource: layer.source.dataSource,
    column: activeColumn,
    limit: MapLayer.defaultMaxCategoricalClasses,
    filters: useFilters ? layer.source.filters : undefined,
    sourceColumns: useFilters ? layer.source.sourceColumns : undefined,
    enabled: activeColumn !== undefined && hasReadyFilters,
  });
  return { distinctQuery, requestKey };
}

function _renderUnpopulatedState(
  distinctQuery: ReturnType<typeof useColumnDistinctValues>,
): ReactNode | undefined {
  if (distinctQuery.isPending) {
    return (
      <p className={css.categoricalCaption}>
        <Trans>Loading categories...</Trans>
      </p>
    );
  }
  if (distinctQuery.isError) {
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
  const { color, isUnpopulated, distinctQuery, legendEntries } = options;
  if (isUnpopulated) {
    const stateNode = _renderUnpopulatedState(distinctQuery);
    if (stateNode) {
      return stateNode;
    }
  }
  const { categoryCounts, otherCount } = _getCategoryCounts({
    color,
    legendEntries,
    distinctData: distinctQuery.data,
  });
  return (
    <CategoricalClassList
      color={color}
      categoryCounts={categoryCounts}
      otherCount={otherCount}
      totalDistinctCount={distinctQuery.data?.totalDistinctCount}
      onLayerChange={options.onLayerChange}
      onUserEdit={options.onUserEdit}
    />
  );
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
  const color =
    layer.symbology.type !== "heatmap" &&
    layer.symbology.color.type === "categorical"
      ? layer.symbology.color
      : undefined;
  const activeColumn = color ? _findActiveColumn({ layer, color }) : undefined;
  const { distinctQuery, requestKey } = useLayerDistinctValues({
    layer,
    activeColumn,
  });
  useAutoPopulateCategories({
    color,
    activeColumn,
    requestKey,
    distinctData: distinctQuery.data,
    isSuccess: distinctQuery.isSuccess,
    onLayerChange,
  });
  if (!color) {
    return null;
  }
  return (
    <>
      {color.value.type === "queryColumn" ? (
        <CategoricalColumnSelect
          layer={layer}
          selectedColumnId={color.value.column}
          onLayerChange={onLayerChange}
          onManualColumnSelect={onUserEdit}
        />
      ) : null}
      {_renderCategoricalControlsBody({
        color,
        isUnpopulated: _needsAutoPopulate(color.categories),
        distinctQuery,
        legendEntries: layer.legend.entries,
        onLayerChange,
        onUserEdit,
      })}
    </>
  );
}
