import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import { match } from "ts-pattern";
import { CategoricalPalettes } from "@/views/GisApp/layers/CategoricalPalettes/CategoricalPalettes";
import { GraduatedRamps } from "@/views/GisApp/layers/GraduatedRamps/GraduatedRamps";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { withQueryColumn } from "@/views/GisApp/layers/MapLayerUpdates/withQueryColumn";
import { getCategoricalColumnsFromLayer } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalColumnsFromLayer/getCategoricalColumnsFromLayer";
import { getDefaultCategoricalColumn } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getDefaultCategoricalColumn/getDefaultCategoricalColumn";
import { getNumericLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getNumericLayerColumns";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { SettledCardinality } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useClassificationCardinalityController";
import type { ProvisionalCategories } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/useProvisionalCategories/provisionalCategoriesHelpers";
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
  currentColor: MapLayer.Color;
  noData: ClassifiedColor["noData"];
  isPlacesLayer?: boolean;
  cardinalityCounts?: ReadonlyMap<QueryColumn.Id, number>;
}>;

function _makeCategoricalColor(
  options: MakeCategoricalColorOptions,
): CreatedColor | undefined {
  if (options.currentColor.type === "categorical") {
    return { color: options.currentColor, column: undefined };
  }
  const column = getDefaultCategoricalColumn({
    columns: getCategoricalColumnsFromLayer(options.layer, {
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
  const currentColor = layer.symbology.color;
  const noData =
    currentColor.type === "single"
      ? { color: CategoricalPalettes.defaultNoDataColor, label: "" }
      : currentColor.noData;
  return match(mode)
    .with("single", () => {
      return _makeSingleColor(currentColor);
    })
    .with("categorical", () => {
      return _makeCategoricalColor({
        layer,
        currentColor,
        noData,
        isPlacesLayer,
        cardinalityCounts,
      });
    })
    .with("graduated", () => {
      const defaults =
        currentColor.type === "graduated"
          ? undefined
          : _getDefaultGraduatedValue(layer);
      const value =
        currentColor.type === "graduated"
          ? currentColor.value
          : defaults?.value;
      return value
        ? _makeGraduatedColor({ value, column: defaults?.column, noData })
        : undefined;
    })
    .exhaustive();
}

function _isColorMode(value: string | null): value is ColorMode {
  return value === "single" || value === "categorical" || value === "graduated";
}

type ModeSelectionOptions = Readonly<
  Omit<Props, "colorType"> & { mode: string | null }
>;

function _applyModeSelection(options: ModeSelectionOptions): void {
  const { layer, mode, onProvisionalCategoriesChange } = options;
  if (!_isColorMode(mode) || layer.symbology.type === "heatmap") {
    return;
  }
  // An unconfirmed switch to categories is all that separates the two modes.
  if (mode === layer.symbology.color.type) {
    onProvisionalCategoriesChange(undefined);
    return;
  }
  const nextColor = _createColor({
    layer,
    mode,
    isPlacesLayer: options.isPlacesLayer,
    cardinalityCounts: options.cardinality.counts,
  });
  if (!nextColor) {
    return;
  }
  const { color, column } = nextColor;
  if (
    color.type === "categorical" &&
    column &&
    !options.cardinality.isSettled
  ) {
    onProvisionalCategoriesChange({ layerId: layer.id, color, column });
    return;
  }
  onProvisionalCategoriesChange(undefined);
  options.onLayerChange((currentLayer) => {
    return MapLayerUpdates.withLayerColor({
      layer: column
        ? withQueryColumn({ layer: currentLayer, column })
        : currentLayer,
      color,
    });
  });
}

/** Switches the layer between single, categorical, and graduated color. */
export function ClassificationColorModeSelect({
  layer,
  colorType,
  isPlacesLayer,
  cardinality,
  onProvisionalCategoriesChange,
  onLayerChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const isCategoriesDisabled =
    getCategoricalColumnsFromLayer(layer, { isPlacesLayer }).allColumns
      .length === 0 && colorType !== "categorical";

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
        _applyModeSelection({
          layer,
          mode,
          isPlacesLayer,
          cardinality,
          onProvisionalCategoriesChange,
          onLayerChange,
        });
      }}
    />
  );
}
