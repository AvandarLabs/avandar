import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { makeCategoricalLayer } from "./MapLayerUpdates.categoricalColor.fixtures";

describe("MapLayerUpdates categorical color helpers", () => {
  it("switches categorical column, adds it to queryColumns, clears categories, and preserves geoBinding", () => {
    const { layer, lat, lng, district } = makeCategoricalLayer();

    const updated = MapLayerUpdates.withCategoryColumn({
      layer,
      column: district,
    });

    expect(updated.geoBinding).toEqual(layer.geoBinding);
    expect(updated.source.queryColumns.map(prop("id"))).toEqual([
      lat.id,
      lng.id,
      layer.source.queryColumns[2]!.id,
      district.id,
    ]);
    expect(updated.symbology).toMatchObject({
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: district.id },
        categories: [],
        other: { color: "#969696", label: "" },
        noData: { color: "#ced4da", label: "" },
      },
    });
  });

  it("returns the same layer reference when switching to the already-active categorical column", () => {
    const { layer, facilityType } = makeCategoricalLayer();

    expect(
      MapLayerUpdates.withCategoryColumn({ layer, column: facilityType }),
    ).toBe(layer);
  });

  it("replaces categories and preserves reference identity when unchanged", () => {
    const { layer } = makeCategoricalLayer();
    const sameCategories = [
      { value: "Clinic", color: "#0072b2", label: "" },
      { value: "Hospital", color: "#e69f00", label: "General hospital" },
    ];
    expect(
      MapLayerUpdates.withCategories({ layer, categories: sameCategories }),
    ).toBe(layer);

    const nextCategories = [
      { value: "Clinic", color: "#0072b2", label: "" },
      { value: "Lab", color: "#009e73", label: "" },
    ];
    const updated = MapLayerUpdates.withCategories({
      layer,
      categories: nextCategories,
    });
    expect(updated.symbology).toMatchObject({
      color: { categories: nextCategories },
    });
  });

  it("updates a single category color or label without mutating its raw value", () => {
    const { layer } = makeCategoricalLayer();

    expect(
      MapLayerUpdates.withCategoryColor({
        layer,
        categoryIndex: 0,
        color: "#0072b2",
      }),
    ).toBe(layer);
    expect(
      MapLayerUpdates.withCategoryColor({
        layer,
        categoryIndex: 99,
        color: "#d55e00",
      }),
    ).toBe(layer);

    const recolored = MapLayerUpdates.withCategoryColor({
      layer,
      categoryIndex: 0,
      color: "#d55e00",
    });
    expect(recolored.symbology).toMatchObject({
      color: {
        categories: [
          { value: "Clinic", color: "#d55e00", label: "" },
          { value: "Hospital", color: "#e69f00", label: "General hospital" },
        ],
      },
    });

    const relabeled = MapLayerUpdates.withCategoryLabel({
      layer: recolored,
      categoryIndex: 0,
      label: "Health clinic",
    });
    expect(relabeled.symbology).toMatchObject({
      color: {
        categories: [
          { value: "Clinic", color: "#d55e00", label: "Health clinic" },
          { value: "Hospital", color: "#e69f00", label: "General hospital" },
        ],
      },
    });
  });

  it("updates Other color and label with reference stability", () => {
    const { layer } = makeCategoricalLayer();

    expect(
      MapLayerUpdates.withCategoryOtherColor({ layer, color: "#969696" }),
    ).toBe(layer);
    expect(
      MapLayerUpdates.withCategoryOtherLabel({ layer, label: "Remaining" }),
    ).toBe(layer);

    const updated = MapLayerUpdates.withCategoryOtherLabel({
      layer: MapLayerUpdates.withCategoryOtherColor({
        layer,
        color: "#486581",
      }),
      label: "All other sites",
    });
    expect(updated.symbology).toMatchObject({
      color: { other: { color: "#486581", label: "All other sites" } },
    });
  });
});
