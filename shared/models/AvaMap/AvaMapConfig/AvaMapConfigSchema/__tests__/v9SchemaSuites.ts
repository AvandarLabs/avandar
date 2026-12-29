import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid.ts";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig.ts";
import { createVersion8FeatureListJson } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/__tests__/v5ToV8SchemaFixtures.ts";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema.ts";
import {
  MapLayer,
  MAX_CATEGORICAL_CLASSES,
} from "$/models/AvaMap/MapLayer/MapLayer.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";

function _createCategories(categoryCount: number): MapLayer.CategoryColor[] {
  return Array.from({ length: categoryCount }, (_, index) => {
    return {
      value: `Category ${index + 1}`,
      color: "#0072b2",
      label: index === 0 ? "Primary" : "",
    };
  });
}

function _createVersion9CategoricalConfig(
  categoryCount: number,
): AvaMapConfig.T {
  const layer = MapLayer.makeEmpty("Facilities");
  const categoricalLayer: MapLayer.T = {
    ...layer,
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: uuid<QueryColumn.Id>() },
        categories: _createCategories(categoryCount),
        other: { color: "#969696", label: "" },
        noData: { color: "#ced4da", label: "" },
      },
    },
  };
  return AvaMapConfig.withLayerAdded({
    config: AvaMapConfig.makeEmpty(),
    layer: categoricalLayer,
  });
}

function _createVersion9CategoricalJson(
  categoryCount: number,
): Record<string, unknown> {
  const config = _createVersion9CategoricalConfig(1);
  const serialized = AvaMapConfigSchema.toJson(config) as Record<
    string,
    unknown
  >;
  const firstLayer = (serialized.layers as Array<Record<string, unknown>>)[0]!;
  const symbology = firstLayer.symbology as Record<string, unknown>;
  const color = symbology.color as Record<string, unknown>;
  return {
    ...serialized,
    layers: [
      {
        ...firstLayer,
        symbology: {
          ...symbology,
          color: {
            ...color,
            categories: _createCategories(categoryCount),
          },
        },
      },
    ],
  };
}

describe("AvaMapConfigSchema v9 categorical color cap", () => {
  it("migrates a version 8 config to version 9 unchanged", () => {
    const version8Json = createVersion8FeatureListJson();
    const parsed = AvaMapConfigSchema.fromJson(version8Json);

    expect(parsed.version).toBe(9);
    expect(parsed.exportLayout.featureList).toEqual(
      (version8Json.exportLayout as { featureList: unknown }).featureList,
    );
  });

  it("round-trips a categorical layer with 10 categories", () => {
    const config = _createVersion9CategoricalConfig(10);

    expect(
      AvaMapConfigSchema.fromJson(AvaMapConfigSchema.toJson(config)),
    ).toEqual(config);
  });

  it("round-trips a categorical layer with 20 categories", () => {
    const config = _createVersion9CategoricalConfig(MAX_CATEGORICAL_CLASSES);

    expect(
      AvaMapConfigSchema.fromJson(AvaMapConfigSchema.toJson(config)),
    ).toEqual(config);
  });

  it("rejects a categorical layer with 21 categories at the json boundary", () => {
    const json = _createVersion9CategoricalJson(MAX_CATEGORICAL_CLASSES + 1);

    expect(() => {
      return AvaMapConfigSchema.fromJson(json);
    }).toThrow();
  });

  it("still rejects a version 8 categorical layer with more than 3 categories", () => {
    const json = { ..._createVersion9CategoricalJson(4), version: 8 };

    expect(() => {
      return AvaMapConfigSchema.fromJson(json);
    }).toThrow();
  });
});
