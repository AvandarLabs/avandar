import { Model } from "@avandar/models";
import { prop } from "@avandar/utils";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { render, screen } from "@/test-utils";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { FeatureInspector } from "@/views/GisApp/panels/FeatureInspector/FeatureInspector";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement } from "react";

type InspectorOptions = Readonly<{
  layer: MapLayer.T | undefined;
  feature: GeoJSON.Feature;
  categoryValueNames?: ReadonlyMap<MapLayer.Id, string>;
}>;

function _makeInspector(options: InspectorOptions): ReactElement {
  return (
    <FeatureInspector
      opened
      onClose={vi.fn()}
      feature={options.feature}
      cluster={undefined}
      layer={options.layer}
      categoryValueNames={options.categoryValueNames ?? new Map()}
      canvasRef={createRef<HTMLDivElement>()}
      mapRef={{ current: undefined }}
      onRowClick={vi.fn()}
      onBackToTable={vi.fn()}
    />
  );
}

/** Renders the drawer. Call `update` to change its props while it is open. */
function _renderInspector(options: InspectorOptions): {
  update: (nextOptions: InspectorOptions) => void;
} {
  const { rerender } = render(_makeInspector(options));
  return {
    update: (nextOptions) => {
      rerender(_makeInspector(nextOptions));
    },
  };
}

function _makeColumn(name: string): QueryColumn.T {
  const now = new Date().toISOString();
  return QueryColumn.makeFromDatasetColumn(
    Model.make("DatasetColumn", {
      id: uuid<DatasetColumn.Id>(),
      datasetId: uuid<Dataset.Id>(),
      workspaceId: uuid<Workspace.Id>(),
      createdAt: now,
      updatedAt: now,
      name,
      originalName: name,
      originalDataType: "VARCHAR",
      dataType: "varchar",
      detectedDataType: "VARCHAR",
      description: undefined,
      columnIdx: 0,
    }),
  );
}

function _makeFeature(properties: Record<string, unknown>): GeoJSON.Feature {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [0, 0] },
    properties,
  };
}

/** A lat/lng layer whose popup lists its columns, as auto-binding leaves it. */
function _makeAutoBoundLayer(): MapLayer.T {
  const latitude = _makeColumn("lat");
  const longitude = _makeColumn("lng");
  const queryColumns = [latitude, longitude, _makeColumn("name")];
  const base = MapLayer.makeEmpty("Facilities");
  return MapLayerUpdates.withDefaultPopupColumns({
    layer: {
      ...base,
      source: { ...base.source, queryColumns },
      geoBinding: {
        type: "latLngColumns",
        latitude: latitude.id,
        longitude: longitude.id,
      },
    },
    availableColumns: queryColumns,
  });
}

/** A layer colored by `status`, with a popup of all fields or just `name`. */
function _makeStatusColoredLayer(
  popupFields: "allFields" | "nameOnly",
): MapLayer.T {
  const nameColumn = _makeColumn("name");
  const statusColumn = _makeColumn("status");
  const base = MapLayer.makeEmpty("Facilities");
  return {
    ...base,
    source: { ...base.source, queryColumns: [nameColumn, statusColumn] },
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: statusColumn.id },
        categories: [{ value: "Active", label: "", color: "#0072b2" }],
        other: { color: "#969696", label: "" },
        noData: { color: "#ced4da", label: "" },
      },
    },
    popup: {
      columnIds: popupFields === "allFields" ? "all" : [nameColumn.id],
      action: {
        label: "Open status",
        urlTemplate: "https://example.test/status/{status}",
      },
    },
  };
}

/** A buffer ring with an empty popup, carrying a source `site_name` label. */
function _makeBufferRingLayer(): MapLayer.T {
  return {
    ...MapLayer.makeEmpty("Site rings"),
    geoBinding: {
      type: "bufferOfLayer",
      layerId: uuid<MapLayer.Id>(),
      distanceMeters: 500,
      distanceUnit: "m",
      labelColumn: uuid<QueryColumn.Id>(),
      dissolve: false,
    },
    popup: { columnIds: [], action: undefined },
  };
}

describe("FeatureInspector popup fields", () => {
  it("shows why a grid cell is suppressed when the popup lists source columns", () => {
    _renderInspector({
      layer: MapLayerUpdates.withGridBin(_makeAutoBoundLayer()),
      feature: _makeFeature({
        __avandar_feature_id: "c1",
        __avandar_boundary_name: "cell",
        __avandar_state: "suppressed",
      }),
    });

    expect(screen.getByText("suppressed")).toBeInTheDocument();
  });

  it("shows a boundary's name, value, and contributor count when the popup lists source columns", () => {
    _renderInspector({
      layer: MapLayerUpdates.withGridBin(_makeAutoBoundLayer()),
      feature: _makeFeature({
        __avandar_boundary_name: "North Kivu",
        __avandar_value: 12,
        __avandar_contributor_count: 7,
      }),
    });

    expect(screen.getByText("North Kivu")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
  });

  it("shows how many rows an aggregated point stands for when the popup lists source columns", () => {
    _renderInspector({
      layer: _makeAutoBoundLayer(),
      feature: _makeFeature({
        point_count: 4210,
        point_count_abbreviated: "4.2k",
      }),
    });

    expect(screen.getByText("4210")).toBeInTheDocument();
  });

  it("hides a color column the popup leaves out", () => {
    _renderInspector({
      layer: _makeStatusColoredLayer("nameOnly"),
      feature: _makeFeature({ name: "Clinic A", status: "Active" }),
    });

    expect(screen.getByText("Clinic A")).toBeInTheDocument();
    expect(screen.queryByText("status")).not.toBeInTheDocument();
    expect(screen.queryByText("Active")).not.toBeInTheDocument();
  });

  it("shows a buffer ring's source label when the ring's popup lists no columns", () => {
    _renderInspector({
      layer: _makeBufferRingLayer(),
      feature: _makeFeature({ site_name: "Clinic A" }),
    });

    expect(screen.getByText("Clinic A")).toBeInTheDocument();
  });

  it("fills a popup link from a column the popup leaves out", () => {
    _renderInspector({
      layer: _makeStatusColoredLayer("nameOnly"),
      feature: _makeFeature({ name: "Clinic A", status: "Active" }),
    });

    expect(screen.getByRole("link", { name: "Open status" })).toHaveAttribute(
      "href",
      "https://example.test/status/Active",
    );
  });

  it.each(["allFields", "nameOnly"] as const)(
    "never shows the keys only paint reads (popup: %s)",
    (popupFields) => {
      const layer = _makeStatusColoredLayer(popupFields);
      _renderInspector({
        layer,
        feature: _makeFeature({
          name: "Clinic A",
          __avandar_category_value_1: "Active",
          __avandar_class_index: 0,
        }),
        categoryValueNames: new Map([[layer.id, "__avandar_category_value_1"]]),
      });

      expect(screen.getByText("Clinic A")).toBeInTheDocument();
      expect(screen.queryByText(/__avandar_/)).not.toBeInTheDocument();
    },
  );

  it.each(["allFields", "nameOnly"] as const)(
    "never shows a copied source column or a formatted count (popup: %s)",
    (popupFields) => {
      _renderInspector({
        layer: _makeStatusColoredLayer(popupFields),
        feature: _makeFeature({
          name: "Clinic A",
          __avandar_denominator: 9100,
          __avandar_disputed_status: "disputed",
          point_count_abbreviated: "4.2K",
        }),
      });

      expect(screen.getByText("Clinic A")).toBeInTheDocument();
      expect(
        screen.queryByText("__avandar_denominator"),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("9100")).not.toBeInTheDocument();
      expect(
        screen.queryByText("__avandar_disputed_status"),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("disputed")).not.toBeInTheDocument();
      expect(
        screen.queryByText("point_count_abbreviated"),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("4.2K")).not.toBeInTheDocument();
    },
  );

  it("shows a selected field whose name only looks like a computed category value", () => {
    const labelColumn = _makeColumn("__avandar_category_value_label");
    const base = MapLayer.makeEmpty("Facilities");
    _renderInspector({
      layer: {
        ...base,
        source: { ...base.source, queryColumns: [labelColumn] },
        popup: { columnIds: [labelColumn.id], action: undefined },
      },
      feature: _makeFeature({ __avandar_category_value_label: "Clinic" }),
    });

    expect(screen.getByText("Clinic")).toBeInTheDocument();
  });
});

describe("FeatureInspector popup fields removed while the drawer is open", () => {
  /** A layer of `columnNames`, all in its popup, colored by the last one. */
  function _makeLayerShowing(columnNames: readonly string[]): MapLayer.T {
    const columns = columnNames.map(_makeColumn);
    const base = _makeStatusColoredLayer("allFields");
    return MapLayerUpdates.withLayerColor({
      layer: {
        ...base,
        source: {
          ...base.source,
          queryColumns: columns,
        },
        popup: { columnIds: columns.map(prop("id")), action: undefined },
      },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: columns.at(-1)!.id },
        categories: [],
        other: { color: "#969696", label: "" },
        noData: { color: "#ced4da", label: "" },
      },
    });
  }

  function _withOnlyFirstField(layer: MapLayer.T): MapLayer.T {
    return MapLayerUpdates.withPopupColumns({
      layer,
      columns: layer.source.queryColumns.slice(0, 1),
    });
  }

  it("hides both a field no longer queried and one only paint still needs", () => {
    const layer = _makeLayerShowing(["facility_name", "country", "tier"]);
    const feature = _makeFeature({
      facility_name: "Clinic Z",
      country: "CA",
      tier: 3,
    });
    const inspector = _renderInspector({ layer, feature });
    expect(screen.getByText("CA")).toBeInTheDocument();

    inspector.update({ layer: _withOnlyFirstField(layer), feature });

    expect(screen.getByText("Clinic Z")).toBeInTheDocument();
    expect(screen.queryByText("country")).not.toBeInTheDocument();
    expect(screen.queryByText("tier")).not.toBeInTheDocument();
  });

  it("hides a source field that is named like a cell count", () => {
    const layer = _makeLayerShowing(["facility_name", "point_count", "tier"]);
    const feature = _makeFeature({ facility_name: "Clinic Z", point_count: 9 });
    const inspector = _renderInspector({ layer, feature });

    inspector.update({ layer: _withOnlyFirstField(layer), feature });

    expect(screen.getByText("Clinic Z")).toBeInTheDocument();
    expect(screen.queryByText("point_count")).not.toBeInTheDocument();
  });

  it("keeps a cell's own count when a removed source field has the same name", () => {
    const layer = _makeLayerShowing(["facility_name", "point_count", "tier"]);
    _renderInspector({
      layer: _withOnlyFirstField(layer),
      feature: _makeFeature({
        point_count: 4210,
        point_count_abbreviated: "4.2k",
      }),
    });

    expect(screen.getByText("4210")).toBeInTheDocument();
  });
});

describe("FeatureInspector paint keys without the feature's own layer", () => {
  const PAINTED_PROPERTIES = {
    facility_type: "Clinic",
    __avandar_category_value_label: "Ordinary",
    __avandar_category_value_1: "3",
    __avandar_class_index: 0,
  };

  it("hides only the paint keys when no layer is selected", () => {
    _renderInspector({
      layer: undefined,
      feature: _makeFeature(PAINTED_PROPERTIES),
      categoryValueNames: new Map([
        [MapLayer.makeEmpty("Clinics").id, "__avandar_category_value_1"],
      ]),
    });

    expect(screen.getByText("Clinic")).toBeInTheDocument();
    expect(screen.getByText("Ordinary")).toBeInTheDocument();
    expect(
      screen.queryByText("__avandar_category_value_1"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("__avandar_class_index")).not.toBeInTheDocument();
  });

  it("keeps the computed category of an open feature hidden after its layer is recolored", () => {
    const layer = MapLayer.makeEmpty("Clinics");
    const feature = _makeFeature(PAINTED_PROPERTIES);
    const inspector = _renderInspector({
      layer,
      feature,
      categoryValueNames: new Map([[layer.id, "__avandar_category_value_1"]]),
    });

    inspector.update({ layer, feature, categoryValueNames: new Map() });

    expect(screen.getByText("Clinic")).toBeInTheDocument();
    expect(
      screen.queryByText("__avandar_category_value_1"),
    ).not.toBeInTheDocument();
  });
});
