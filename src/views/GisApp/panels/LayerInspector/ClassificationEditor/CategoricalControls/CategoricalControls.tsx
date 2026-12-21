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
  layer: MapLayer.T,
  color: CategoricalColor,
): QueryColumn.T | undefined {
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
    const categoryCounts = color.categories.map((_, index) => {
      return valueEntries[index]?.count;
    });
    const otherEntry = valueEntries[color.categories.length];
    return { categoryCounts, otherCount: otherEntry?.count ?? 0 };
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

function _useAutoPopulateCategories(
  options: Readonly<{
    color: CategoricalColor | undefined;
    activeColumn: QueryColumn.T | undefined;
    requestKey: string | undefined;
    distinctData: ColumnDistinctValuesResult | undefined;
    isSuccess: boolean;
    onLayerChange: LayerChangeHandler;
  }>,
): void {
  const { color, activeColumn, requestKey, distinctData, isSuccess, onLayerChange } =
    options;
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

/**
 * Controls for categorical color classification: column picker, auto-populated
 * top distinct values with qualitative palette colors, and inline label/color
 * editing.
 *
 * Rendered by `ClassificationEditor` when `symbology.color.type === "categorical"`.
 */
export function CategoricalControls({
  layer,
  onLayerChange,
  onUserEdit,
}: Readonly<Props>): ReactNode {
  const { symbology } = layer;
  const color =
    symbology.type !== "heatmap" && symbology.color.type === "categorical"
      ? symbology.color
      : undefined;
  const activeColumn = color ? _findActiveColumn(layer, color) : undefined;
  const hasActiveFilters = layer.source.filters.rules.length > 0;
  const hasReadyFilters = MapLayerData.hasReadySourceFilters({
    layer,
    stack: [layer],
  });
  const filtersKey = hasActiveFilters ? JSON.stringify(layer.source.filters) : "";
  const requestKey = activeColumn
    ? `${layer.id}:${activeColumn.id}:${filtersKey}`
    : undefined;
  const distinctQuery = useColumnDistinctValues({
    dataSource: layer.source.dataSource,
    column: activeColumn,
    limit: MapLayer.defaultMaxCategoricalClasses,
    filters: hasActiveFilters && hasReadyFilters ? layer.source.filters : undefined,
    sourceColumns:
      hasActiveFilters && hasReadyFilters ? layer.source.sourceColumns : undefined,
    enabled: activeColumn !== undefined && hasReadyFilters,
  });
  _useAutoPopulateCategories({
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
  const isUnpopulated = _needsAutoPopulate(color.categories);
  const { categoryCounts, otherCount } = _getCategoryCounts({
    color,
    legendEntries: layer.legend.entries,
    distinctData: distinctQuery.data,
  });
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
      {isUnpopulated && distinctQuery.isPending ? (
        <p className={css.categoricalCaption}>
          <Trans>Loading categories...</Trans>
        </p>
      ) : isUnpopulated && distinctQuery.isError ? (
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
      ) : isUnpopulated &&
        distinctQuery.isSuccess &&
        distinctQuery.data.values.length === 0 ? (
        <p className={css.categoricalCaption}>
          <Trans>No values found in this column.</Trans>
        </p>
      ) : (
        <CategoricalClassList
          color={color}
          categoryCounts={categoryCounts}
          otherCount={otherCount}
          totalDistinctCount={distinctQuery.data?.totalDistinctCount}
          onLayerChange={onLayerChange}
          onUserEdit={onUserEdit}
        />
      )}
    </>
  );
}
