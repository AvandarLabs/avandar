import { useEffect } from "react";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

/** Persisted derived legend payload for one map layer. */
export type LayerLegendUpdate = {
  layerFingerprint: string;
  breaks: readonly MapLayer.LegendBreak[];
  entries: readonly MapLayer.LegendEntry[];
  sizeStops: readonly MapLayer.SizeLegendStop[];
};

function _makeFingerprintFromMapLayer(layer: MapLayer.T): string {
  return JSON.stringify({
    source: layer.source,
    geoBinding: layer.geoBinding,
    symbology: layer.symbology,
    sensitivity: layer.sensitivity,
  });
}

function _isLegendEqual({
  layer,
  update,
}: {
  layer: MapLayer.T;
  update: LayerLegendUpdate;
}): boolean {
  return (
    JSON.stringify(layer.legend.breaks) === JSON.stringify(update.breaks) &&
    JSON.stringify(layer.legend.entries) === JSON.stringify(update.entries) &&
    JSON.stringify(layer.legend.sizeStops) === JSON.stringify(update.sizeStops)
  );
}

function _hasApplicableUpdate({
  mapConfig,
  updates,
}: {
  mapConfig: AvaMapConfig.T;
  updates: ReadonlyMap<MapLayer.Id, LayerLegendUpdate>;
}): boolean {
  return mapConfig.layers.some((layer) => {
    const update = updates.get(layer.id);
    return (
      update !== undefined &&
      update.layerFingerprint === _makeFingerprintFromMapLayer(layer) &&
      !_isLegendEqual({ layer, update })
    );
  });
}

/** Applies every legend update whose fingerprint still matches its layer. */
function _withLegendUpdates(
  options: Readonly<{
    mapConfig: AvaMapConfig.T;
    legendUpdates: ReadonlyMap<MapLayer.Id, LayerLegendUpdate>;
  }>,
): AvaMapConfig.T {
  const layers = options.mapConfig.layers.map((layer) => {
    const update = options.legendUpdates.get(layer.id);
    if (
      !update ||
      update.layerFingerprint !== _makeFingerprintFromMapLayer(layer) ||
      _isLegendEqual({ layer, update })
    ) {
      return layer;
    }
    return {
      ...layer,
      legend: {
        ...layer.legend,
        breaks: update.breaks,
        entries: update.entries,
        sizeStops: update.sizeStops,
      },
    } as MapLayer.T;
  });
  return { ...options.mapConfig, layers };
}

function usePersistedLayerLegends(options: {
  mapConfig: AvaMapConfig.T;
  legendUpdates: ReadonlyMap<MapLayer.Id, LayerLegendUpdate>;
  updateConfig: (update: (current: AvaMapConfig.T) => AvaMapConfig.T) => void;
}): void {
  const { legendUpdates, mapConfig, updateConfig } = options;
  useEffect(
    function persistDerivedLayerLegends() {
      if (!_hasApplicableUpdate({ mapConfig, updates: legendUpdates })) {
        return;
      }
      updateConfig((current) => {
        return _withLegendUpdates({ mapConfig: current, legendUpdates });
      });
    },
    [legendUpdates, mapConfig, updateConfig],
  );
}

/** Fingerprint and persistence helpers for derived layer legends. */
export const PersistedLayerLegends = {
  /** Makes fingerprint from map layer. */
  makeFingerprintFromMapLayer: _makeFingerprintFromMapLayer,
  /** Provides persisted layer legends to calling components. */
  usePersistedLayerLegends,
  /** Applies matching legend updates to a config without persisting them. */
  withLegendUpdates: _withLegendUpdates,
};
