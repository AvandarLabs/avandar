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

/** A config persisted as `version`, whose layer schema is the caller's. */
function _createJson(
  options: Readonly<{ version: number; layers: readonly unknown[] }>,
): Record<string, unknown> {
  return { ...AvaMapConfig.makeEmpty(), ...options };
}

/** What a user gets back after saving a map and opening it again. */
function _saveAndReopen(config: AvaMapConfig.T): AvaMapConfig.T {
  return AvaMapConfigSchema.fromJson(AvaMapConfigSchema.toJson(config));
}

/** Each layer's stored spread choice, with a missing key named "unset". */
function _getSpreadChoices(config: AvaMapConfig.T): unknown[] {
  return config.layers.map((layer) => {
    return "spreadsStackedPoints" in layer
      ? layer.spreadsStackedPoints
      : "unset";
  });
}

/** An aggregate-only area layer colored by `categoryCount` categories. */
function _makeAggregateOnlyCategoricalLayer(categoryCount: number): MapLayer.T {
  return MapLayer.withSensitivity(
    {
      ...MapLayer.createArea("Districts"),
      symbology: {
        ...MapLayer.createDefaultFillSymbology(),
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: uuid<QueryColumn.Id>() },
          categories: Array.from({ length: categoryCount }, (_, index) => {
            return { value: `${index}`, color: "#0072b2", label: "" };
          }),
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    },
    { mode: "aggregateOnly", minCellCount: 5, minGeoLevel: "admin2" },
  );
}

/** An area layer that buffers itself and is filtered by itself. */
function _makeSelfReferencingLayers(): Record<
  "buffer" | "spatialFilter",
  MapLayer.T
> {
  const layer = MapLayer.createArea("Zone");
  return {
    buffer: {
      ...layer,
      geoBinding: {
        type: "bufferOfLayer",
        layerId: layer.id,
        distanceMeters: 1000,
        distanceUnit: "m",
        labelColumn: undefined,
        dissolve: false,
      },
    },
    spatialFilter: { ...layer, spatialFilter: { layerId: layer.id } },
  };
}

describe("AvaMapConfigSchema v10 spread stacked points", () => {
  it("migrates a version 9 config without giving any layer a spread choice", () => {
    const parsed = AvaMapConfigSchema.fromJson(
      _createJson({
        version: 9,
        layers: [MapLayer.makeEmpty("Cases"), MapLayer.createArea("Districts")],
      }),
    );

    expect(parsed.version).toBe(10);
    expect(_getSpreadChoices(parsed)).toEqual(["unset", "unset"]);
  });

  it("keeps every version 9 field when migrating to version 10", () => {
    const json = { ...createVersion8FeatureListJson(), version: 9 };

    expect(AvaMapConfigSchema.fromJson(json)).toEqual({ ...json, version: 10 });
  });

  it("keeps an aggregate-only layer's 20 categories when migrating from version 9", () => {
    const layer = _makeAggregateOnlyCategoricalLayer(MAX_CATEGORICAL_CLASSES);
    const parsed = AvaMapConfigSchema.fromJson(
      _createJson({ version: 9, layers: [layer] }),
    );

    expect(parsed.layers).toEqual([layer]);
  });

  it("rejects an aggregate-only layer with 21 categories", () => {
    const layer = _makeAggregateOnlyCategoricalLayer(
      MAX_CATEGORICAL_CLASSES + 1,
    );

    expect(() => {
      return AvaMapConfigSchema.fromJson(
        _createJson({ version: 10, layers: [layer] }),
      );
    }).toThrow();
  });

  it("reopens a migrated version 9 config unchanged after a save", () => {
    const parsed = AvaMapConfigSchema.fromJson(
      _createJson({ version: 9, layers: [MapLayer.makeEmpty("Cases")] }),
    );

    expect(_saveAndReopen(parsed)).toEqual(parsed);
    expect(_getSpreadChoices(_saveAndReopen(parsed))).toEqual(["unset"]);
  });

  it.each([8, 9])(
    "rejects a version %i layer that already carries a spread choice",
    (version) => {
      const layer = MapLayer.makeEmpty("Cases");

      expect(
        AvaMapConfigSchema.fromJson(_createJson({ version, layers: [layer] }))
          .layers,
      ).toHaveLength(1);
      expect(() => {
        return AvaMapConfigSchema.fromJson(
          _createJson({
            version,
            layers: [{ ...layer, spreadsStackedPoints: true }],
          }),
        );
      }).toThrow("spreadsStackedPoints");
    },
  );

  it("tells a missing spread choice from an explicit false after a save and reopen", () => {
    const config: AvaMapConfig.T = {
      ...AvaMapConfig.makeEmpty(),
      layers: [
        MapLayer.makeEmpty("Schools"),
        { ...MapLayer.makeEmpty("Clinics"), spreadsStackedPoints: false },
        { ...MapLayer.makeEmpty("Cases"), spreadsStackedPoints: true },
      ],
    };
    const reopened = _saveAndReopen(config);

    expect(reopened).toEqual(config);
    expect(_getSpreadChoices(reopened)).toEqual(["unset", false, true]);
    expect(_getSpreadChoices(_saveAndReopen(reopened))).toEqual([
      "unset",
      false,
      true,
    ]);
  });

  it("keeps a spread choice on an aggregate-only layer", () => {
    const layer = MapLayer.withSensitivity(
      { ...MapLayer.createArea("Districts"), spreadsStackedPoints: false },
      { mode: "aggregateOnly", minCellCount: 5, minGeoLevel: "admin2" },
    );
    const reopened = _saveAndReopen({
      ...AvaMapConfig.makeEmpty(),
      layers: [layer],
    });

    expect(reopened.layers[0]?.sensitivity.mode).toBe("aggregateOnly");
    expect(_getSpreadChoices(reopened)).toEqual([false]);
  });

  it.each(["yes", 1, null])(
    "rejects %j as a spread choice",
    (spreadsStackedPoints) => {
      const layer = { ...MapLayer.makeEmpty("Cases"), spreadsStackedPoints };

      expect(() => {
        return AvaMapConfigSchema.fromJson(
          _createJson({ version: 10, layers: [layer] }),
        );
      }).toThrow("spreadsStackedPoints");
    },
  );

  it.each([9, 10])("rejects a version %i buffer cycle", (version) => {
    expect(() => {
      return AvaMapConfigSchema.fromJson(
        _createJson({
          version,
          layers: [_makeSelfReferencingLayers().buffer],
        }),
      );
    }).toThrow("Buffer layer chain contains a cycle");
  });

  it.each([9, 10])("rejects a version %i spatial filter cycle", (version) => {
    expect(() => {
      return AvaMapConfigSchema.fromJson(
        _createJson({
          version,
          layers: [_makeSelfReferencingLayers().spatialFilter],
        }),
      );
    }).toThrow("Spatial filter chain contains a cycle");
  });
});
