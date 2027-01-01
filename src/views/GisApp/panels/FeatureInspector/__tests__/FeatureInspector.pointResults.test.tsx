import { Model } from "@avandar/models";
import { createRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { fireEvent, render, screen, within } from "@/test-utils";
import { PAINT_PROPERTY_NAMES } from "@/views/GisApp/panels/FeatureInspector/FeatureInspector.constants";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { PointResults } from "@/views/GisApp/useFeatureInspector";
import type { ComponentProps, ReactElement } from "react";

// The inspector's cluster table reaches the real `maplibre-gl`, which cannot
// load in jsdom.
vi.mock("maplibre-gl", () => {
  return { Map: vi.fn(), NavigationControl: vi.fn() };
});

const { FeatureInspector } =
  await import("@/views/GisApp/panels/FeatureInspector/FeatureInspector");

type Props = ComponentProps<typeof FeatureInspector>;

function _makeColumn(name: string): QueryColumn.T {
  return QueryColumn.makeFromDatasetColumn(
    Model.make("DatasetColumn", {
      id: uuid<DatasetColumn.Id>(),
      datasetId: uuid<Dataset.Id>(),
      workspaceId: uuid<Workspace.Id>(),
      createdAt: "2026-11-09T00:00:00.000Z",
      updatedAt: "2026-11-09T00:00:00.000Z",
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

/** A layer whose popup lists one column and links to `path`. */
function _makeLayer(
  options: Readonly<{ name: string; column: string; path: string }>,
): MapLayer.T {
  const column = _makeColumn(options.column);
  const base = MapLayer.makeEmpty(options.name);
  return {
    ...base,
    source: { ...base.source, queryColumns: [column] },
    popup: {
      columnIds: [column.id],
      action: {
        label: `Open ${options.column}`,
        urlTemplate: `https://example.test/${options.path}`,
      },
    },
  };
}

/** Rows numbered from zero, each carrying both layers' columns. */
function _makeRows(
  options: Readonly<{ prefix: string; count: number }>,
): GeoJSON.Feature[] {
  return Array.from({ length: options.count }, (_, id) => {
    const value = `${options.prefix}${id}`;
    return {
      type: "Feature",
      id,
      properties: { request: value, school: value },
      geometry: { type: "Point", coordinates: [10, 10] },
    };
  });
}

const getSource = vi.fn();
const onBackToTable = vi.fn();
const onPageChange = vi.fn();
const onView = vi.fn();

function _makeInspector(props: Partial<Props>): ReactElement {
  return (
    <FeatureInspector
      opened
      onClose={vi.fn()}
      feature={undefined}
      cluster={undefined}
      layer={undefined}
      categoryValueNames={new Map()}
      canvasRef={createRef<HTMLDivElement>()}
      mapRef={{ current: { getSource } as never }}
      onRowClick={vi.fn()}
      onBackToTable={onBackToTable}
      {...props}
    />
  );
}

function _makeResults(groups: PointResults["groups"]): PointResults {
  return { groups, onPageChange, onView };
}

function _getGroups(): HTMLElement[] {
  return within(
    screen.getByRole("region", { name: /^Points here/ }),
  ).getAllByRole("group", { name: /^(Requests|Schools) / });
}

const REQUESTS = _makeLayer({
  name: "Requests",
  column: "request",
  path: "requests/{request}",
});
const SCHOOLS = _makeLayer({
  name: "Schools",
  column: "school",
  path: "schools/{school}",
});
const REQUEST_ROWS = _makeRows({ prefix: "R", count: 51 });
const SCHOOL_ROWS = _makeRows({ prefix: "S", count: 51 });

/** Both 51-row groups, with Schools on `schoolPage`. */
function _makeStack(schoolPage: number): PointResults {
  return _makeResults([
    { layer: REQUESTS, features: REQUEST_ROWS, page: 1 },
    { layer: SCHOOLS, features: SCHOOL_ROWS, page: schoolPage },
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("FeatureInspector point results", () => {
  it("counts every row of every layer in the title", () => {
    render(_makeInspector({ pointResults: _makeStack(1) }));

    expect(
      screen.getByRole("region", { name: "Points here (102)" }),
    ).toBeInTheDocument();
  });

  it("gives each layer a table of only its own columns", () => {
    render(_makeInspector({ pointResults: _makeStack(1) }));

    const [requests, schools] = _getGroups();
    expect(requests).toHaveAccessibleName("Requests (51)");
    expect(schools).toHaveAccessibleName("Schools (51)");
    expect(
      within(schools!).queryByRole("columnheader", { name: "request" }),
    ).toBeNull();
  });

  it("shows 50 rows of each layer per page", () => {
    render(_makeInspector({ pointResults: _makeStack(1) }));

    _getGroups().forEach((group) => {
      expect(
        within(group).getAllByRole("button", { name: /^View details for / }),
      ).toHaveLength(50);
    });
  });

  it("shows each layer its own page", () => {
    render(_makeInspector({ pointResults: _makeStack(2) }));

    expect(screen.getByText("R0")).toBeInTheDocument();
    expect(screen.getByText("S50")).toBeInTheDocument();
  });

  it("asks to change the page of only the paged layer", () => {
    render(_makeInspector({ pointResults: _makeStack(1) }));

    const schools = _getGroups()[1]!;
    fireEvent.click(within(schools).getByRole("button", { name: "2" }));

    expect(onPageChange).toHaveBeenCalledWith({
      layerId: SCHOOLS.id,
      page: 2,
    });
  });

  it("views a row on a later page with its owning layer", () => {
    render(_makeInspector({ pointResults: _makeStack(2) }));

    fireEvent.click(
      screen.getByRole("button", { name: "View details for S50" }),
    );

    expect(onView).toHaveBeenCalledWith({
      layerId: SCHOOLS.id,
      feature: SCHOOL_ROWS[50],
    });
  });

  it("neither fetches leaves nor offers to zoom for plain points", () => {
    render(_makeInspector({ pointResults: _makeStack(1) }));

    expect(getSource).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Zoom to cluster" }),
    ).toBeNull();
  });

  it("keeps a table for a layer with a single lower row", () => {
    render(
      _makeInspector({
        pointResults: _makeResults([
          { layer: REQUESTS, features: REQUEST_ROWS, page: 1 },
          { layer: SCHOOLS, features: SCHOOL_ROWS.slice(0, 1), page: 1 },
        ]),
      }),
    );

    const schools = _getGroups()[1]!;
    expect(schools).toHaveAccessibleName("Schools (1)");
    expect(within(schools).getByRole("table")).toBeInTheDocument();
  });

  /** The drawer with S50, the lower layer's last row, opened. */
  const detail = {
    pointResults: _makeStack(2),
    feature: SCHOOL_ROWS[50],
    layer: SCHOOLS,
  };

  it("offers the lower owner's action for its opened row", () => {
    render(_makeInspector(detail));

    expect(screen.getByRole("link", { name: "Open school" })).toHaveAttribute(
      "href",
      "https://example.test/schools/S50",
    );
  });

  it("offers the way back from an opened row to the results", () => {
    render(_makeInspector(detail));

    fireEvent.click(screen.getByRole("button", { name: "Back to results" }));

    expect(onBackToTable).toHaveBeenCalledOnce();
  });

  it("shows the retained page once the opened row is closed", () => {
    const { rerender } = render(_makeInspector(detail));

    rerender(_makeInspector({ pointResults: detail.pointResults }));

    expect(screen.getByText("S50")).toBeInTheDocument();
  });
});

const PAINT_NAME = [...PAINT_PROPERTY_NAMES][0]!;

/** A places layer that also queries `place_id` under the name `identifier`. */
function _makePlacesLayer(datasetId: Dataset.Id): MapLayer.T {
  const base = MapLayer.makeEmpty("Schools");
  const dataset = Model.make("Dataset", {
    id: datasetId,
    createdAt: "2026-11-09T00:00:00.000Z",
    updatedAt: "2026-11-09T00:00:00.000Z",
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: "Schools",
    sourceType: "virtual",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    workspaceId: uuid<Workspace.Id>(),
  });
  return {
    ...base,
    source: {
      ...base.source,
      dataSource: dataset,
      queryColumns: [
        _makeColumn("school"),
        { ..._makeColumn("place_id"), outputAlias: "identifier" },
        // Queried, so only the drawer's hiding rules keep them out of view.
        _makeColumn("category_key"),
        _makeColumn(PAINT_NAME),
      ],
    },
  };
}

function _makePoint(properties: Record<string, unknown>): GeoJSON.Feature {
  return {
    type: "Feature",
    properties,
    geometry: { type: "Point", coordinates: [10, 10] },
  };
}

describe("FeatureInspector point results hidden fields", () => {
  const datasetId = uuid<Dataset.Id>();
  const places = _makePlacesLayer(datasetId);
  const ordinary = MapLayer.makeEmpty("Requests");
  const ordinaryRows = ["a", "b"].map((place_id) => {
    return _makePoint({ place_id });
  });
  const school = _makePoint({
    school: "Lakeside",
    place_id: "p1",
    identifier: "p1",
    category_key: "p1",
    [PAINT_NAME]: "p1",
  });
  const onEdit = vi.fn();
  const shared: Partial<Props> = {
    categoryValueNames: new Map([[places.id, "category_key"]]),
    placeActions: {
      placesDatasetIds: new Set([datasetId]),
      onEdit,
      onMove: vi.fn(),
      onDelete: vi.fn(),
    },
    pointResults: _makeResults([
      { layer: ordinary, features: ordinaryRows, page: 1 },
      { layer: places, features: [school], page: 1 },
    ]),
  };
  const hidden = /^(place_id|identifier|p1|category_key)$/;
  const detail = { ...shared, feature: school, layer: places };

  it("keeps internal fields out of the places layer's table", () => {
    render(_makeInspector(shared));

    const schools = _getGroups()[1]!;
    expect(within(schools).getByText("Lakeside")).toBeInTheDocument();
    expect(within(schools).queryByText(hidden)).toBeNull();
    expect(within(schools).queryByText(PAINT_NAME)).toBeNull();
  });

  it("shows another layer's own place_id column", () => {
    render(_makeInspector(shared));

    const requests = _getGroups()[0]!;
    expect(within(requests).getByText("place_id")).toBeInTheDocument();
  });

  it("views the exact feature of each row that has no ID", () => {
    render(_makeInspector(shared));

    within(_getGroups()[0]!)
      .getAllByRole("row")
      .slice(1)
      .forEach((row) => {
        fireEvent.click(row);
      });

    expect(onView.mock.calls[0]![0].feature).toBe(ordinaryRows[0]);
    expect(onView.mock.calls[1]![0].feature).toBe(ordinaryRows[1]);
  });

  it("keeps internal fields out of an opened place's details", () => {
    render(_makeInspector(detail));

    expect(screen.queryByText(hidden)).toBeNull();
    expect(screen.queryByText(PAINT_NAME)).toBeNull();
  });

  it("edits the place an opened row's hidden place_id names", () => {
    render(_makeInspector(detail));

    fireEvent.click(screen.getByRole("button", { name: "Edit place" }));

    expect(onEdit).toHaveBeenCalledWith({ datasetId, placeId: "p1" });
  });
});

/**
 * A layer with its popup on all fields whose saved query selects only what
 * `binding` reads, and whose hydrated source also has `loc_name`.
 */
function _makeAllFieldsLayer(
  options: Readonly<{
    name: string;
    coordinates: readonly string[];
    binding: "geometryColumn" | "latLngColumns";
  }>,
): MapLayer.T {
  const coordinates = options.coordinates.map(_makeColumn);
  const [first, second] = coordinates;
  const base = MapLayer.makeEmpty(options.name);
  return {
    ...base,
    source: {
      ...base.source,
      queryColumns: coordinates,
      sourceColumns: [...coordinates, _makeColumn("loc_name")],
    },
    geoBinding:
      options.binding === "geometryColumn"
        ? {
            type: "geometryColumn",
            column: first!.id,
            encoding: "wkt",
            family: "point",
            simplification: undefined,
            sourceCrs: undefined,
          }
        : {
            type: "latLngColumns",
            latitude: first!.id,
            longitude: second!.id,
          },
  };
}

describe("FeatureInspector point results with all fields", () => {
  it.each([
    { binding: "geometryColumn" as const, coordinates: ["the_geom"] },
    { binding: "latLngColumns" as const, coordinates: ["lat", "lon"] },
  ])("names each row of a $binding layer", (options) => {
    const layer = _makeAllFieldsLayer({ name: "Schools", ...options });
    const rows = ["Lakeside", "Hillview"].map((loc_name) => {
      return _makePoint({ loc_name });
    });

    render(
      _makeInspector({
        pointResults: _makeResults([{ layer, features: rows, page: 1 }]),
      }),
    );

    const schools = _getGroups()[0]!;
    expect(within(schools).getByText("Lakeside")).toBeInTheDocument();
    expect(within(schools).getByText("Hillview")).toBeInTheDocument();
    expect(
      within(schools)
        .getAllByRole("columnheader")
        .map((header) => {
          return header.textContent;
        }),
    ).toEqual(["loc_name", ""]);
  });
});
