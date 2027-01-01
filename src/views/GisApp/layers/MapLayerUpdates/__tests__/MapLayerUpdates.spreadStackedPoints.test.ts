import { describe, expect, it } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";

describe("spread stacked points updates", () => {
  it.each([true, false])(
    "records a choice of %s on a layer that had none",
    (spreadsStackedPoints) => {
      const layer = MapLayer.makeEmpty("Cases");

      expect(
        MapLayerUpdates.withSpreadsStackedPoints({
          layer,
          spreadsStackedPoints,
        }),
      ).toEqual({ ...layer, spreadsStackedPoints });
    },
  );

  it("replaces an earlier choice", () => {
    const updated = MapLayerUpdates.withSpreadsStackedPoints({
      layer: { ...MapLayer.makeEmpty("Cases"), spreadsStackedPoints: true },
      spreadsStackedPoints: false,
    });

    expect(updated.spreadsStackedPoints).toBe(false);
  });

  it.each([true, false])(
    "returns the same layer when the choice is already %s",
    (spreadsStackedPoints) => {
      const layer = { ...MapLayer.makeEmpty("Cases"), spreadsStackedPoints };

      expect(
        MapLayerUpdates.withSpreadsStackedPoints({
          layer,
          spreadsStackedPoints,
        }),
      ).toBe(layer);
    },
  );
});
