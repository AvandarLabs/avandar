import { vi } from "vitest";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

type SymbologyChange = {
  nextType: string;
  remembered?: MapLayer.Symbology;
  valueColumn?: QueryColumn.T;
};

function _isStandardLayer(layer: MapLayer.T): layer is MapLayer.Standard {
  return layer.sensitivity.mode !== "aggregateOnly";
}

function _applySymbologyType({
  defaultColumnId,
  layer,
  change,
}: Readonly<{
  defaultColumnId: QueryColumn.Id;
  layer: MapLayer.T;
  change: SymbologyChange;
}>): MapLayer.T {
  if (!_isStandardLayer(layer)) {
    return layer;
  }
  if (
    layer.symbology.type !== "circle" &&
    layer.symbology.type !== "proportionalSymbol"
  ) {
    return layer;
  }
  const { color, stroke } = layer.symbology;
  if (change.nextType === "circle") {
    const circleSymbology: MapLayer.Symbology =
      change.remembered?.type === "circle"
        ? change.remembered
        : { type: "circle", radius: 6, color, stroke };
    return { ...layer, symbology: circleSymbology };
  }
  const symbolSymbology: MapLayer.Symbology =
    change.remembered?.type === "proportionalSymbol"
      ? change.remembered
      : {
          type: "proportionalSymbol",
          value: change.valueColumn?.id ?? defaultColumnId,
          minRadius: 4,
          maxRadius: 24,
          scale: "sqrt",
          color,
          stroke,
        };
  return { ...layer, symbology: symbolSymbology };
}

function _patchSymbology({
  layer,
  patch,
}: Readonly<{
  layer: MapLayer.T;
  patch: Record<string, unknown>;
}>): MapLayer.T {
  return {
    ...layer,
    symbology: { ...layer.symbology, ...patch },
  } as MapLayer.T;
}

/** Builds the MapLayerUpdates mock used by StyleSection tests. */
export function createStyleSectionMapLayerUpdatesMock(
  defaultColumnId: QueryColumn.Id,
): { MapLayerUpdates: Record<string, unknown> } {
  return {
    MapLayerUpdates: {
      getQueryColumnFromLayer: vi.fn(() => {
        return undefined;
      }),
      withSymbologyType: vi.fn((options) => {
        return _applySymbologyType({ defaultColumnId, ...options });
      }),
      withSymbolColor: vi.fn(({ layer, color }) => {
        return _patchSymbology({
          layer,
          patch: { color: { type: "single", color } },
        });
      }),
      withCircleRadius: vi.fn(({ layer, radius }) => {
        return _patchSymbology({ layer, patch: { radius } });
      }),
      withSymbolSizeColumn: vi.fn(({ layer, column }) => {
        return _patchSymbology({
          layer,
          patch: { type: "proportionalSymbol", value: column?.id },
        });
      }),
      withMaxSymbolRadius: vi.fn(({ layer, maxRadius }) => {
        return _patchSymbology({ layer, patch: { maxRadius } });
      }),
      withMinSymbolRadius: vi.fn(({ layer, minRadius }) => {
        return _patchSymbology({ layer, patch: { minRadius } });
      }),
      withSymbolScale: vi.fn(({ layer, scale }) => {
        return _patchSymbology({ layer, patch: { scale } });
      }),
      withStroke: vi.fn(({ layer, stroke }) => {
        return _patchSymbology({
          layer,
          patch: { stroke: { ...layer.symbology.stroke, ...stroke } },
        });
      }),
    },
  };
}
