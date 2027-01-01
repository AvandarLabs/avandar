import { describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { createTextQueryColumn } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { renderHook, waitFor } from "@/test-utils";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { PersistedLayerLegends } from "./PersistedLayerLegends";
import type { LayerLegendUpdate } from "./PersistedLayerLegends";

describe("PersistedLayerLegends.usePersistedLayerLegends", () => {
  const createMapConfig = () => {
    return {
      ...AvaMapConfig.makeEmpty(),
      layers: [MapLayer.makeEmpty("Cases")],
    } satisfies AvaMapConfig.T;
  };

  it("persists changed breaks, entries, and size stops in one update", async () => {
    const mapConfig = createMapConfig();
    const layer = mapConfig.layers[0]!;
    const updateConfig = vi.fn();
    const breaks = [{ lower: undefined, upper: 10 }];
    const entries = [
      { type: "value" as const, color: "#f00", label: "< 10", count: 2 },
    ];
    const sizeStops = [{ value: 10, radiusPx: 4, label: "10" }];

    renderHook(() => {
      PersistedLayerLegends.usePersistedLayerLegends({
        mapConfig,
        legendUpdates: new Map([
          [
            layer.id,
            {
              layerFingerprint:
                PersistedLayerLegends.makeFingerprintFromMapLayer(layer),
              breaks,
              entries,
              sizeStops,
            },
          ],
        ]),
        updateConfig,
      });
    });

    await waitFor(() => {
      expect(updateConfig).toHaveBeenCalledOnce();
    });
    const updated = updateConfig.mock.calls[0]![0](mapConfig);
    expect(updated.layers[0]!.legend).toMatchObject({
      breaks,
      entries,
      sizeStops,
    });
  });

  it("does not update equal legend output", () => {
    const mapConfig = createMapConfig();
    const layer = mapConfig.layers[0]!;
    const updateConfig = vi.fn();

    renderHook(() => {
      PersistedLayerLegends.usePersistedLayerLegends({
        mapConfig,
        legendUpdates: new Map([
          [
            layer.id,
            {
              layerFingerprint:
                PersistedLayerLegends.makeFingerprintFromMapLayer(layer),
              breaks: layer.legend.breaks,
              entries: layer.legend.entries,
              sizeStops: layer.legend.sizeStops,
            },
          ],
        ]),
        updateConfig,
      });
    });

    expect(updateConfig).not.toHaveBeenCalled();
  });

  it("ignores a result from an older layer configuration", () => {
    const mapConfig = createMapConfig();
    const updateConfig = vi.fn();

    renderHook(() => {
      PersistedLayerLegends.usePersistedLayerLegends({
        mapConfig,
        legendUpdates: new Map([
          [
            mapConfig.layers[0]!.id,
            {
              layerFingerprint: "stale",
              breaks: [{ lower: undefined, upper: 10 }],
              entries: [],
              sizeStops: [],
            },
          ],
        ]),
        updateConfig,
      });
    });

    expect(updateConfig).not.toHaveBeenCalled();
  });
});

describe("PersistedLayerLegends.withLegendUpdates", () => {
  it("writes an update whose fingerprint matches and skips a stale one", () => {
    const current = MapLayer.makeEmpty("Coverage");
    const stale = MapLayer.makeEmpty("Schools");
    const entries = [
      {
        type: "value" as const,
        color: "#c92a2a",
        label: "Below 95%",
        count: 4,
      },
    ];
    const mapConfig = {
      ...AvaMapConfig.makeEmpty(),
      layers: [current, stale],
    } satisfies AvaMapConfig.T;

    const updated = PersistedLayerLegends.withLegendUpdates({
      mapConfig,
      legendUpdates: new Map([
        [
          current.id,
          {
            layerFingerprint:
              PersistedLayerLegends.makeFingerprintFromMapLayer(current),
            breaks: [],
            entries,
            sizeStops: [],
          },
        ],
        [
          stale.id,
          {
            layerFingerprint: "an older layer",
            breaks: [],
            entries,
            sizeStops: [],
          },
        ],
      ]),
    });

    expect(updated.layers[0]!.legend.entries).toEqual(entries);
    expect(updated.layers[1]!.legend.entries).toEqual([]);
  });
});

describe("PersistedLayerLegends.getLegendUpdatesForMapConfig", () => {
  const savedLayer = createQueryableLayer();
  const savedConfig = _createConfig(savedLayer);
  const drawnConfig = _createConfig({
    ...savedLayer,
    spreadsStackedPoints: true,
    source: {
      ...savedLayer.source,
      queryColumns: [
        ...savedLayer.source.queryColumns,
        createTextQueryColumn("location_match"),
      ],
    },
  });
  const drawnLegend = {
    breaks: [],
    entries: [
      { type: "value" as const, color: "#c92a2a", label: "High", count: 4 },
    ],
    sizeStops: [],
  };

  function _createConfig(layer: MapLayer.T): AvaMapConfig.T {
    return { ...AvaMapConfig.makeEmpty(), layers: [layer] };
  }

  /** The legend derived by drawing `config`, moved to the saved config. */
  function _getSavedLayerUpdates(
    config: AvaMapConfig.T,
  ): Map<MapLayer.Id, LayerLegendUpdate> {
    const layerFingerprint = PersistedLayerLegends.makeFingerprintFromMapLayer(
      config.layers[0]!,
    );
    return PersistedLayerLegends.getLegendUpdatesForMapConfig({
      legendUpdates: new Map([
        [savedLayer.id, { layerFingerprint, ...drawnLegend }],
      ]),
      sourceConfig: drawnConfig,
      targetConfig: savedConfig,
    });
  }

  it("gives a saved layer the legend of its drawn copy and nothing else", () => {
    const updated = PersistedLayerLegends.withLegendUpdates({
      mapConfig: savedConfig,
      legendUpdates: _getSavedLayerUpdates(drawnConfig),
    });

    expect(updated).toEqual({
      ...savedConfig,
      layers: [
        { ...savedLayer, legend: { ...savedLayer.legend, ...drawnLegend } },
      ],
    });
  });

  it("leaves out a legend that was not derived from the drawn layer", () => {
    const olderConfig = _createConfig({
      ...drawnConfig.layers[0]!,
      sensitivity: { mode: "jitter", radiusMeters: 500 },
    } as MapLayer.T);

    expect(_getSavedLayerUpdates(olderConfig).size).toBe(0);
  });

  it.each<[string, Partial<MapLayer.Standard>]>([
    ["source", { source: { ...savedLayer.source, queryColumns: [] } }],
    ["location columns", { geoBinding: undefined }],
    [
      "style",
      {
        symbology: {
          ...savedLayer.symbology,
          color: { type: "single", color: "#123456" },
        } as MapLayer.Standard["symbology"],
      },
    ],
    ["sensitivity", { sensitivity: { mode: "jitter", radiusMeters: 500 } }],
  ])(
    "keeps the legend of a saved layer whose %s changed after the map was drawn",
    async (_part, change) => {
      const updateConfig = vi.fn();
      renderHook(() => {
        PersistedLayerLegends.usePersistedLayerLegends({
          mapConfig: savedConfig,
          legendUpdates: _getSavedLayerUpdates(drawnConfig),
          updateConfig,
        });
      });
      await waitFor(() => {
        expect(updateConfig).toHaveBeenCalled();
      });
      const currentLegend = {
        ...savedLayer.legend,
        entries: [
          { type: "value" as const, color: "#009e73", label: "Low", count: 1 },
        ],
      };
      const currentConfig = _createConfig({
        ...savedLayer,
        ...change,
        legend: currentLegend,
      } as MapLayer.T);

      const updated = updateConfig.mock.lastCall![0](currentConfig);

      expect(updated.layers).toEqual(currentConfig.layers);
    },
  );
});
