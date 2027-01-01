/**
 * A located dataset, a virtual dataset over it, and maps of both, for the
 * located map publication tests.
 */
import { Model } from "@avandar/models";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { DASHBOARD } from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

/** A virtual dataset selecting the located dataset's rows and locations. */
export const VIRTUAL_DATASET_ID =
  "22222222-2222-4222-8222-222222222242" as Dataset.Id;
/** A stored dataset without locations, read as soon as it is asked for. */
export const FAST_DATASET_ID =
  "22222222-2222-4222-8222-222222222243" as Dataset.Id;
/** A second stored dataset without locations. */
export const SLOW_DATASET_ID =
  "22222222-2222-4222-8222-222222222244" as Dataset.Id;

/** Where the address is found first, as `[longitude, latitude]`. */
export const FIRST_POSITION = [-73, 40] as const;
/** Where the address is after its match is edited. */
export const EDITED_POSITION = [-74, 41] as const;

/** The virtual dataset's definition. */
export const VIRTUAL_SQL = `SELECT street, status, latitude, longitude, location_match FROM "${LOCATED_DATASET_ID}"`;

/** The located dataset's stored rows: two at one address, which stack. */
export const LOCATED_ROWS_SQL = `SELECT * FROM (VALUES
  ('123 Main St', 'Bogota', 'open'),
  ('123 Main St', 'Bogota', 'closed')
) AS t(street, city, status)`;

const LOCATED_COLUMNS: readonly DatasetColumn.T[] = [
  ...makeLocatedColumnsForTest(),
  makeLocatedColumnForTest({
    id: "33333333-3333-4333-8333-333333333306" as DatasetColumn.Id,
    originalName: "status",
    columnIdx: 5,
  }),
];

/** Every dataset's catalog columns. */
export const COLUMNS: readonly DatasetColumn.T[] = [
  ...LOCATED_COLUMNS,
  ...["street", "status", "latitude", "longitude", "location_match"].map(
    (name, columnIdx) => {
      return {
        ...LOCATED_COLUMNS.find((column) => {
          return column.name === name;
        })!,
        id: `33333333-3333-4333-8333-33333333336${columnIdx}` as DatasetColumn.Id,
        datasetId: VIRTUAL_DATASET_ID,
        columnIdx,
      };
    },
  ),
  ...[FAST_DATASET_ID, SLOW_DATASET_ID].map((datasetId, index) => {
    return makeLocatedColumnForTest({
      id: `33333333-3333-4333-8333-33333333337${index}` as DatasetColumn.Id,
      datasetId,
      originalName: "name",
    });
  }),
];

function _makeDataset(
  options: Readonly<{ id: Dataset.Id; sourceType: Dataset.T["sourceType"] }>,
): Dataset.T {
  return Model.make("Dataset", {
    ...options,
    createdAt: DASHBOARD.createdAt,
    updatedAt: DASHBOARD.updatedAt,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: `Dataset ${options.id}`,
    ownerId: LOCATED_USER_ID as Dataset.T["ownerId"],
    ownerProfileId: DASHBOARD.ownerProfileId,
    workspaceId: LOCATED_WORKSPACE_ID,
  });
}

/** Every dataset in the workspace. */
export const DATASETS: readonly Dataset.T[] = [
  _makeDataset({ id: LOCATED_DATASET_ID, sourceType: "csv_file" }),
  _makeDataset({ id: VIRTUAL_DATASET_ID, sourceType: "virtual" }),
  _makeDataset({ id: FAST_DATASET_ID, sourceType: "csv_file" }),
  _makeDataset({ id: SLOW_DATASET_ID, sourceType: "csv_file" }),
];

/** Keeps the rows with a status, or every row without one. */
function _makeStatusFilters(
  options: Readonly<{ columnId: QueryColumn.Id; status: string | undefined }>,
): MapLayer.Standard["source"]["filters"] {
  const { columnId, status } = options;
  return {
    type: "group",
    combinator: "AND",
    rules: status
      ? [{ type: "rule", columnId, operator: "=", value: status }]
      : [],
  };
}

/** A point layer over a dataset's found locations, listing each street. */
function _makePointLayer(
  options: Readonly<{ datasetId: Dataset.Id; status?: string }>,
): MapLayer.Standard {
  const { datasetId, status } = options;
  const [street, latitude, longitude, statusColumn] = [
    "street",
    "latitude",
    "longitude",
    "status",
  ].map((name) => {
    return QueryColumn.makeFromDatasetColumn(
      COLUMNS.find((column) => {
        return column.datasetId === datasetId && column.name === name;
      })!,
    );
  });
  const columns = [street!, latitude!, longitude!, statusColumn!];
  const empty = MapLayer.makeEmpty("Clinics");
  return {
    ...empty,
    popup: { columnIds: [street!.id], action: undefined },
    source: {
      ...empty.source,
      dataSource: DATASETS.find(({ id }) => {
        return id === datasetId;
      }),
      queryColumns: columns,
      sourceColumns: columns,
      filters: _makeStatusFilters({ columnId: statusColumn!.id, status }),
    },
    geoBinding: {
      type: "latLngColumns",
      latitude: latitude!.id,
      longitude: longitude!.id,
    },
  };
}

function _makeMap(
  options: Readonly<{ id: string; name: string; layer: MapLayer.T }>,
): AvaMap.T {
  return Model.make("AvaMap", {
    id: options.id as AvaMap.Id,
    name: options.name,
    workspaceId: LOCATED_WORKSPACE_ID,
    ownerId: DASHBOARD.ownerId,
    ownerProfileId: DASHBOARD.ownerProfileId,
    createdAt: DASHBOARD.createdAt,
    updatedAt: DASHBOARD.updatedAt,
    description: undefined,
    isPublic: false,
    isRestricted: false,
    slug: undefined,
    config: { ...AvaMapConfig.makeEmpty(), layers: [options.layer] },
  });
}

/** A map of the open rows of the virtual dataset. */
export const VIRTUAL_MAP = _makeMap({
  id: "66666666-6666-4666-8666-666666666601",
  name: "Open clinics",
  layer: _makePointLayer({ datasetId: VIRTUAL_DATASET_ID, status: "open" }),
});
/** A map of every row of the located dataset itself. */
export const LOCATED_MAP = _makeMap({
  id: "66666666-6666-4666-8666-666666666602",
  name: "All clinics",
  layer: _makePointLayer({ datasetId: LOCATED_DATASET_ID }),
});

/** Limits both datasets to the columns the two maps show. */
export const LIMITED_SETTINGS: PublishSettings.T = {
  version: 1,
  slices: {
    [LOCATED_DATASET_ID]: {
      mode: "custom",
      columns: ["street", "status", "latitude", "longitude", "location_match"],
      rowFilters: [],
    },
    [VIRTUAL_DATASET_ID]: {
      mode: "custom",
      columns: ["street", "status", "latitude", "longitude"],
      rowFilters: [],
    },
  },
};

/** The two publish policies every case runs under. */
export const POLICIES: ReadonlyArray<{
  policy: string;
  settings: PublishSettings.T;
}> = [
  { policy: "default", settings: { version: 1, slices: {} } },
  { policy: "limited", settings: LIMITED_SETTINGS },
];
