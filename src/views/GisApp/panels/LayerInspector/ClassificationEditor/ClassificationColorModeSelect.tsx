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
import type { SettledCardinality } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useClassificationCardinalityController";
import type { ProvisionalCategories } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useProvisionalCategories";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  /** The mode shown, which an unconfirmed switch sets ahead of `layer`. */
  colorType: MapLayer.Color["type"];
  isPlacesLayer: boolean;
  cardinality: SettledCardinality;
  onProvisionalCategoriesChange: (
    provisional: ProvisionalCategories | undefined,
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

function _makeSingleColor(current: MapLayer.Color): CreatedColor {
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

function _makeGraduatedColor(
  options: Readonly<{
    value: MapLayer.LayerValue;
    column: QueryColumn.T | undefined;
    noData: ClassifiedColor["noData"];
  }>,
): CreatedColor {
  return {
    column: options.column,
    color: {
      type: "graduated",
      value: options.value,
      ramp: GraduatedRamps.presets.blue,
      classification: { method: "quantile", classCount: 5 },
      normalization: undefined,
      noData: options.noData,
      classLabels: Array.from({ length: 5 }, () => {
        return undefined;
      }),
    },
  };
}

type MakeCategoricalColorOptions = Readonly<{
  layer: MapLayer.T;
  current: MapLayer.Color;
  noData: ClassifiedColor["noData"];
  isPlacesLayer?: boolean;
  cardinalityCounts?: ReadonlyMap<QueryColumn.Id, number>;
}>;

function _makeCategoricalColor(
  options: MakeCategoricalColorOptions,
): CreatedColor | undefined {
  if (options.current.type === "categorical") {
    return { color: options.current, column: undefined };
  }
  const column = getDefaultCategoricalColumn({
    columns: getCategoricalLayerColumns(options.layer, {
      isPlacesLayer: options.isPlacesLayer,
    }),
    countsByColumnId: options.cardinalityCounts,
  });
  if (!column) {
    return undefined;
  }
  return {
    column,
    color: {
      type: "categorical",
      value: { type: "queryColumn", column: column.id },
      categories: [],
      other: { color: CategoricalPalettes.defaultOtherColor, label: "" },
      noData: options.noData,
    },
  };
}

function _createColor(
  options: Readonly<{
    layer: MapLayer.T;
    mode: ColorMode;
    isPlacesLayer?: boolean;
    cardinalityCounts?: ReadonlyMap<QueryColumn.Id, number>;
  }>,
): CreatedColor | undefined {
  const { layer, mode, isPlacesLayer, cardinalityCounts } = options;
  if (layer.symbology.type === "heatmap") {
    return undefined;
  }
  const current = layer.symbology.color;
  if (mode === "single") {
    return _makeSingleColor(current);
  }
  const noData =
    current.type === "single"
      ? { color: CategoricalPalettes.defaultNoDataColor, label: "" }
      : current.noData;
  if (mode === "categorical") {
    return _makeCategoricalColor({
      layer,
      current,
      noData,
      isPlacesLayer,
      cardinalityCounts,
    });
  }
  const defaults =
    current.type === "graduated" ? undefined : _getDefaultGraduatedValue(layer);
  const value = current.type === "graduated" ? current.value : defaults?.value;
  return value
    ? _makeGraduatedColor({ value, column: defaults?.column, noData })
    : undefined;
}

function _isColorMode(value: string | null): value is ColorMode {
  return value === "single" || value === "categorical" || value === "graduated";
}

function _applyModeSelection(
  options: Readonly<{
    props: Readonly<Props>;
    mode: string | null;
  }>,
): void {
  const { props, mode } = options;
  if (!_isColorMode(mode) || props.layer.symbology.type === "heatmap") {
    return;
  }
  // An unconfirmed switch to categories is all that separates the two modes.
  if (mode === props.layer.symbology.color.type) {
    props.onProvisionalCategoriesChange(undefined);
    return;
  }
  const nextColor = _createColor({
    layer: props.layer,
    mode,
    isPlacesLayer: props.isPlacesLayer,
    cardinalityCounts: props.cardinality.counts,
  });
  if (!nextColor) {
    return;
  }
  const { color, column } = nextColor;
  if (color.type === "categorical" && column && !props.cardinality.isSettled) {
    props.onProvisionalCategoriesChange({
      layerId: props.layer.id,
      color,
      column,
    });
    return;
  }
  props.onProvisionalCategoriesChange(undefined);
  props.onLayerChange((current) => {
    return MapLayerUpdates.withLayerColor({
      layer: column ? withQueryColumn({ layer: current, column }) : current,
      color,
    });
  });
}

/** Switches the layer between single, categorical, and graduated color. */
export function ClassificationColorModeSelect(
  props: Readonly<Props>,
): ReactNode {
  const { t } = useLingui();
  const isCategoriesDisabled =
    getCategoricalLayerColumns(props.layer, {
      isPlacesLayer: props.isPlacesLayer,
    }).allColumns.length === 0 && props.colorType !== "categorical";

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
      value={props.colorType}
      allowDeselect={false}
      onChange={(mode) => {
        _applyModeSelection({ props, mode });
      }}
    />
  );
}
