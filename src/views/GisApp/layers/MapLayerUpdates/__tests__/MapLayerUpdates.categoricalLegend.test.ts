import { describe, expect, it } from "vitest";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { makeCategoricalLayer } from "./MapLayerUpdates.categoricalColor.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

const ENTRIES: readonly MapLayer.LegendEntry[] = [
  { type: "value", color: "#0072b2", label: "Clinic", count: 2 },
];

function _makeClassifiedLayer(): MapLayer.T {
  const { layer } = makeCategoricalLayer();
  return { ...layer, legend: { ...layer.legend, entries: ENTRIES } };
}

describe("MapLayerUpdates categorical legend", () => {
  // Emptying the legend on a presentation edit leaves it blank for as long as
  // the author keeps typing, because each keystroke lands before the rebuilt
  // legend is painted.
  it.each([
    [
      "a category label",
      (layer: MapLayer.T) => {
        return MapLayerUpdates.withCategoryLabel({
          layer,
          categoryIndex: 0,
          label: "Health clinic",
        });
      },
    ],
    [
      "a category color",
      (layer: MapLayer.T) => {
        return MapLayerUpdates.withCategoryColor({
          layer,
          categoryIndex: 0,
          color: "#d55e00",
        });
      },
    ],
    [
      "the Other label",
      (layer: MapLayer.T) => {
        return MapLayerUpdates.withCategoryOtherLabel({
          layer,
          label: "Elsewhere",
        });
      },
    ],
  ])("keeps the legend while editing %s", (_, edit) => {
    const edited = edit(_makeClassifiedLayer());

    expect(edited.legend.entries).toBe(ENTRIES);
  });

  it("empties the legend when the matched values change", () => {
    const edited = MapLayerUpdates.withCategories({
      layer: _makeClassifiedLayer(),
      categories: [{ value: "Lab", color: "#009e73", label: "" }],
    });

    expect(edited.legend.entries).toEqual([]);
  });
});
