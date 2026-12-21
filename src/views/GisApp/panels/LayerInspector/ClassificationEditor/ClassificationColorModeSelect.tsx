import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { CategoricalPalettes } from "@/views/GisApp/layers/CategoricalPalettes/CategoricalPalettes";
import { GraduatedRamps } from "@/views/GisApp/layers/GraduatedRamps/GraduatedRamps";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { withQueryColumn } from "@/views/GisApp/layers/MapLayerUpdates/withQueryColumn";
import { getCategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalLayerColumns/getCategoricalLayerColumns";
import { getDefaultCategoricalColumn } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getDefaultCategoricalColumn/getDefaultCategoricalColumn";
import { getNumericLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getNumericLayerColumns";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

/** Pending lowest-cardinality column upgrade while cardinality is still loading. */
export type PendingCardinalityUpgrade = {
  layerId: MapLayer.Id;
  initialColumnId: QueryColumn.Id;
};

type Props = {
  layer: MapLayer.T;
  colorType: MapLayer.Color["type"];
  cardinalityCounts?: ReadonlyMap<QueryColumn.Id, number>;
  isCardinalitySettled?: boolean;
  onPendingCardinalityUpgrade?: (
    pending: PendingCardinalityUpgrade | undefined,
  ) => void;
  onLayerChange: LayerChangeHandler;
};

type ColorMode = "single" | "categorical" | "graduated";
type ClassifiedColor = Exclude<MapLayer.Color, { type: "single" }>;
type CreatedColor = {
  color: MapLayer.Color;
  column: QueryColumn.T | undefined;
};

function _getDefaultGraduatedValue(layer: MapLayer.T):
  | {
      value: MapLayer.LayerValue;
      column: QueryColumn.T | undefined;
    }
  | undefined {
  const binding = layer.geoBinding;
  if (
    binding?.type === "joinToBoundaries" ||
    binding?.type === "aggregatePointsToBoundaries" ||
    binding?.type === "binPointsToGrid"
  ) {
    return {
      value: {
        type: "areaAggregation",
        outputValueId: binding.aggregation.outputValueId,
      },
      column: undefined,
    };
  }
  const column = getNumericLayerColumns(layer)[0];
  return column
    ? { value: { type: "queryColumn", column: column.id }, column }
    : undefined;
}

function _makeGraduatedColor({
  value,
  column,
  noData,
}: Readonly<{
  value: MapLayer.LayerValue;
  column: QueryColumn.T | undefined;
  noData: ClassifiedColor["noData"];
}>): CreatedColor {
  return {
    column,
    color: {
      type: "graduated",
      value,
      ramp: GraduatedRamps.presets.blue,
      classification: { method: "quantile", classCount: 5 },
      normalization: undefined,
      noData,
      classLabels: Array.from({ length: 5 }, () => {
        return undefined;
      }),
    },
  };
}

function _makeCategoricalColor({
  column,
  noData,
}: Readonly<{
  column: QueryColumn.T;
  noData: ClassifiedColor["noData"];
}>): CreatedColor {
  return {
    column,
    color: {
      type: "categorical",
      value: { type: "queryColumn", column: column.id },
      categories: [],
      other: { color: CategoricalPalettes.defaultOtherColor, label: "" },
      noData,
    },
  };
}

function _createColor({
  layer,
  mode,
  cardinalityCounts,
}: Readonly<{
  layer: MapLayer.T;
  mode: ColorMode;
  cardinalityCounts?: ReadonlyMap<QueryColumn.Id, number>;
}>): CreatedColor | undefined {
  if (layer.symbology.type === "heatmap") {
    return undefined;
  }
  const current = layer.symbology.color;
  if (mode === "single") {
    const color =
      current.type === "single"
        ? current.color
        : current.type === "graduated"
          ? current.ramp[0]
          : current.categories[0]?.color;
    return {
      color: { type: "single", color: color ?? "#228be6" },
      column: undefined,
    };
  }
  const noData =
    current.type === "single"
      ? { color: CategoricalPalettes.defaultNoDataColor, label: "" }
      : current.noData;
  if (mode === "categorical") {
    if (current.type === "categorical") {
      return { color: current, column: undefined };
    }
    const column = getDefaultCategoricalColumn({
      columns: getCategoricalLayerColumns(layer),
      countsByColumnId: cardinalityCounts,
    });
    return column ? _makeCategoricalColor({ column, noData }) : undefined;
  }
  const defaults =
    current.type === "graduated" ? undefined : _getDefaultGraduatedValue(layer);
  const value =
    current.type === "graduated" ? current.value : defaults?.value;
  return value
    ? _makeGraduatedColor({ value, column: defaults?.column, noData })
    : undefined;
}

function _isColorMode(value: string | null): value is ColorMode {
  return value === "single" || value === "categorical" || value === "graduated";
}

/** Switches the layer between single, categorical, and graduated color. */
export function ClassificationColorModeSelect({
  layer,
  colorType,
  cardinalityCounts,
  isCardinalitySettled,
  onPendingCardinalityUpgrade,
  onLayerChange,
}: Props): ReactNode {
  const { t } = useLingui();
  const categoricalColumns = getCategoricalLayerColumns(layer);
  const isCategoriesDisabled =
    categoricalColumns.allColumns.length === 0 && colorType !== "categorical";

  return (
    <Select
      label={t`Color mode`}
      data={[
        { value: "single", label: t`Single color` },
        {
          value: "categorical",
          label: t`Categories`,
          disabled: isCategoriesDisabled,
        },
        { value: "graduated", label: t`Graduated` },
      ]}
      value={colorType}
      allowDeselect={false}
      onChange={(mode) => {
        if (!_isColorMode(mode)) {
          return;
        }
        const nextColor = _createColor({ layer, mode, cardinalityCounts });
        if (!nextColor) {
          return;
        }
        onPendingCardinalityUpgrade?.(
          mode === "categorical" && !isCardinalitySettled && nextColor.column
            ? { layerId: layer.id, initialColumnId: nextColor.column.id }
            : undefined,
        );
        onLayerChange((current) => {
          const withColumn = nextColor.column
            ? withQueryColumn({ layer: current, column: nextColor.column })
            : current;
          return MapLayerUpdates.withLayerColor({
            layer: withColumn,
            color: nextColor.color,
          });
        });
      }}
    />
  );
}
