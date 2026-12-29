import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid.ts";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer.ts";
import {
  createBoundLayer,
  createNumericColumn,
} from "$/models/AvaMap/MapLayer/MapLayerModule/__tests__/MapLayerModule.fixtures.ts";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";

describe("MapLayer.toGeoBinding", () => {
  it("returns undefined when the layer has no binding", () => {
    const layer = MapLayer.makeEmpty("Cases");
    expect(MapLayer.toGeoBinding(layer)).toBeUndefined();
  });

  it("maps column ids to the names rows are keyed by", () => {
    const latitude = QueryColumn.makeFromDatasetColumn(
      createNumericColumn("lat"),
    );
    const longitude = QueryColumn.makeFromDatasetColumn(
      createNumericColumn("lon"),
    );
    const layer = {
      ...MapLayer.makeEmpty("Cases"),
      source: {
        ...MapLayer.makeEmpty("Cases").source,
        queryColumns: [latitude, longitude],
      },
      geoBinding: {
        type: "latLngColumns" as const,
        latitude: latitude.id,
        longitude: longitude.id,
      },
    };

    expect(MapLayer.toGeoBinding(layer)).toEqual({
      type: "latLngColumns",
      latitudeColumnName: "lat",
      longitudeColumnName: "lon",
    });
  });

  it("returns undefined when a bound column is not in the query", () => {
    const latitude = QueryColumn.makeFromDatasetColumn(
      createNumericColumn("lat"),
    );
    const layer = {
      ...MapLayer.makeEmpty("Cases"),
      geoBinding: {
        type: "latLngColumns" as const,
        latitude: latitude.id,
        longitude: latitude.id,
      },
    };
    expect(MapLayer.toGeoBinding(layer)).toBeUndefined();
  });

  it("returns undefined when only latitude is set", () => {
    const latitude = QueryColumn.makeFromDatasetColumn(
      createNumericColumn("lat"),
    );
    const layer = {
      ...MapLayer.makeEmpty("Cases"),
      source: {
        ...MapLayer.makeEmpty("Cases").source,
        queryColumns: [latitude],
      },
      geoBinding: {
        type: "latLngColumns" as const,
        latitude: latitude.id,
        longitude: undefined,
      },
    };
    expect(MapLayer.toGeoBinding(layer)).toBeUndefined();
  });

  it("returns undefined when only longitude is set", () => {
    const longitude = QueryColumn.makeFromDatasetColumn(
      createNumericColumn("lon"),
    );
    const layer = {
      ...MapLayer.makeEmpty("Cases"),
      source: {
        ...MapLayer.makeEmpty("Cases").source,
        queryColumns: [longitude],
      },
      geoBinding: {
        type: "latLngColumns" as const,
        latitude: undefined,
        longitude: longitude.id,
      },
    };
    expect(MapLayer.toGeoBinding(layer)).toBeUndefined();
  });

  it("starts resolving only once the second axis is added", () => {
    const latitude = QueryColumn.makeFromDatasetColumn(
      createNumericColumn("lat"),
    );
    const longitude = QueryColumn.makeFromDatasetColumn(
      createNumericColumn("lon"),
    );
    const emptyLayer = MapLayer.makeEmpty("Cases");
    const withLatitudeOnly = {
      ...emptyLayer,
      source: { ...emptyLayer.source, queryColumns: [latitude] },
      geoBinding: {
        type: "latLngColumns" as const,
        latitude: latitude.id,
        longitude: undefined,
      },
    };
    expect(MapLayer.toGeoBinding(withLatitudeOnly)).toBeUndefined();

    const withBothAxes = {
      ...withLatitudeOnly,
      source: {
        ...withLatitudeOnly.source,
        queryColumns: [latitude, longitude],
      },
      geoBinding: {
        ...withLatitudeOnly.geoBinding,
        longitude: longitude.id,
      },
    };
    expect(MapLayer.toGeoBinding(withBothAxes)).toEqual({
      type: "latLngColumns",
      latitudeColumnName: "lat",
      longitudeColumnName: "lon",
    });
  });
});

describe("toPopupColumnNames", () => {
  it("returns every non-coordinate column name when set to all", () => {
    const layer = createBoundLayer();
    expect(MapLayer.toPopupColumnNames(layer)).toBe("all");
  });

  it("resolves selected column ids to the names rows are keyed by", () => {
    const bound = createBoundLayer();
    const [firstColumn] = bound.source.queryColumns;
    const layer: MapLayer.T = {
      ...bound,
      popup: { columnIds: [firstColumn!.id], action: undefined },
    };
    expect(MapLayer.toPopupColumnNames(layer)).toEqual([
      QueryColumn.getDerivedColumnName(firstColumn!),
    ]);
  });

  it("drops a selected column that is no longer in the layer's query", () => {
    const bound = createBoundLayer();
    const layer: MapLayer.T = {
      ...bound,
      popup: {
        columnIds: [uuid<QueryColumn.Id>()],
        action: undefined,
      },
    };
    expect(MapLayer.toPopupColumnNames(layer)).toEqual([]);
  });
});

describe("MapLayer.isAreaGeoBinding", () => {
  it("treats a buffer as a polygon output", () => {
    expect(
      MapLayer.isAreaGeoBinding({
        type: "bufferOfLayer",
        layerId: uuid<MapLayer.Id>(),
        distanceMeters: 805,
        distanceUnit: "mi",
        labelColumn: undefined,
        dissolve: false,
      }),
    ).toBe(true);
  });

  it("does not treat latitude and longitude points as a polygon output", () => {
    expect(
      MapLayer.isAreaGeoBinding({
        type: "latLngColumns",
        latitude: uuid<QueryColumn.Id>(),
        longitude: uuid<QueryColumn.Id>(),
      }),
    ).toBe(false);
  });
});

describe("MapLayer.isPointGeoBinding", () => {
  it("treats a point geometry column as points", () => {
    expect(
      MapLayer.isPointGeoBinding({
        type: "geometryColumn",
        column: uuid<QueryColumn.Id>(),
        encoding: "wkt",
        family: "point",
        simplification: undefined,
        sourceCrs: undefined,
      }),
    ).toBe(true);
  });

  it("does not treat a polygon geometry column as points", () => {
    expect(
      MapLayer.isPointGeoBinding({
        type: "geometryColumn",
        column: uuid<QueryColumn.Id>(),
        encoding: "wkt",
        family: "polygon",
        simplification: undefined,
        sourceCrs: undefined,
      }),
    ).toBe(false);
  });
});
