/** Maps query-facing column names to Parquet originalName headers. */

import { describe, expect, it } from "vitest";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";

const LAT_ID = "11111111-1111-4111-8111-111111111111" as DatasetColumn.Id;
const LNG_ID = "11111111-1111-4111-8111-111111111112" as DatasetColumn.Id;
const MATCH_ID = "11111111-1111-4111-8111-111111111113" as DatasetColumn.Id;
const STREET_ID = "11111111-1111-4111-8111-111111111114" as DatasetColumn.Id;
const CITY_ID = "11111111-1111-4111-8111-111111111115" as DatasetColumn.Id;
const ID_COL_ID = "11111111-1111-4111-8111-111111111116" as DatasetColumn.Id;
const NOTES_ID = "11111111-1111-4111-8111-111111111117" as DatasetColumn.Id;

const LOCATION_COLUMNS: DatasetLocationColumns = {
  addressColumnOriginalNames: ["street", "city"],
  outputColumnNames: {
    latitude: "lat_renamed",
    longitude: "longitude_2",
    locationMatch: "match_quality",
  },
};

const LOCATION_BINDING = {
  latitudeColumnId: LAT_ID,
  longitudeColumnId: LNG_ID,
  matchColumnId: MATCH_ID,
} as const;

const LOCATED_DATASET_COLUMNS = [
  { id: ID_COL_ID, name: "record_id", originalName: "id" },
  { id: STREET_ID, name: "street_addr", originalName: "street" },
  { id: CITY_ID, name: "city_name", originalName: "city" },
  { id: NOTES_ID, name: "notes", originalName: "notes" },
  { id: LAT_ID, name: "lat_renamed", originalName: "latitude" },
  { id: LNG_ID, name: "longitude_2", originalName: "longitude_2" },
  { id: MATCH_ID, name: "match_quality", originalName: "location_match" },
] as const;

describe("getParquetColumnNamesFromNeeded", () => {
  it("maps a renamed view name to originalName", () => {
    expect(
      getParquetColumnNamesFromNeeded({
        needed: ["display_status"],
        datasetColumns: [
          { name: "display_status", originalName: "status" },
          { name: "id", originalName: "id" },
        ],
      }),
    ).toEqual(["status"]);
  });

  it("keeps originalName when the query already used it", () => {
    expect(
      getParquetColumnNamesFromNeeded({
        needed: ["status"],
        datasetColumns: [
          { name: "display_status", originalName: "status" },
          { name: "id", originalName: "id" },
        ],
      }),
    ).toEqual(["status"]);
  });

  it("returns 'all' when needed is 'all'", () => {
    expect(
      getParquetColumnNamesFromNeeded({
        needed: "all",
        datasetColumns: [{ name: "a", originalName: "a" }],
      }),
    ).toBe("all");
  });

  it("stores 'all' when the finite set names every originalName", () => {
    expect(
      getParquetColumnNamesFromNeeded({
        needed: ["a", "b"],
        datasetColumns: [
          { name: "a", originalName: "a" },
          { name: "b", originalName: "b" },
        ],
      }),
    ).toBe("all");
  });

  it("passes unknown names through", () => {
    expect(
      getParquetColumnNamesFromNeeded({
        needed: ["ghost"],
        datasetColumns: [{ name: "a", originalName: "a" }],
      }),
    ).toEqual(["ghost"]);
  });

  it("expands each renamed or suffixed location output to stored address headers", () => {
    ["lat_renamed", "longitude_2", "match_quality"].forEach((outputName) => {
      const needed = getParquetColumnNamesFromNeeded({
        needed: [outputName],
        datasetColumns: LOCATED_DATASET_COLUMNS,
        locationColumns: LOCATION_COLUMNS,
      });

      expect(needed).toEqual(["city", "street"]);
    });
  });

  it("expands two location outputs plus an ordinary alias into normalized headers", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["lat_renamed", "match_quality", "record_id"],
      datasetColumns: LOCATED_DATASET_COLUMNS,
      locationColumns: LOCATION_COLUMNS,
    });

    expect(needed).toEqual(["city", "id", "street"]);
  });

  it("keeps a real latitude column on an unbound dataset", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["latitude"],
      datasetColumns: [
        { name: "latitude", originalName: "latitude" },
        { name: "notes", originalName: "notes" },
      ],
    });

    expect(needed).toEqual(["latitude"]);
  });

  it("returns 'all' when expanded headers cover all real physical headers excluding copies", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["lat_renamed", "record_id"],
      datasetColumns: [
        { id: ID_COL_ID, name: "record_id", originalName: "id" },
        { id: STREET_ID, name: "street_addr", originalName: "street" },
        { id: CITY_ID, name: "city_name", originalName: "city" },
        {
          id: NOTES_ID,
          name: "street_original",
          originalName: "street",
          dictionaryBindingId: "dict-1",
        },
        { id: LAT_ID, name: "lat_renamed", originalName: "latitude" },
        { id: LNG_ID, name: "longitude_2", originalName: "longitude_2" },
        { id: MATCH_ID, name: "match_quality", originalName: "location_match" },
      ],
      locationColumns: LOCATION_COLUMNS,
    });

    expect(needed).toBe("all");
  });

  it("maps ordinary aliases without reinterpreting stored address headers as aliases", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["lat_renamed", "street"],
      datasetColumns: [
        { id: STREET_ID, name: "street_addr", originalName: "street" },
        { id: CITY_ID, name: "city_name", originalName: "city" },
        { id: ID_COL_ID, name: "street", originalName: "other_col" },
        { id: NOTES_ID, name: "notes", originalName: "notes" },
        { id: LAT_ID, name: "lat_renamed", originalName: "latitude" },
        { id: LNG_ID, name: "longitude_2", originalName: "longitude_2" },
        { id: MATCH_ID, name: "match_quality", originalName: "location_match" },
      ],
      locationColumns: LOCATION_COLUMNS,
    });

    expect(needed).toEqual(["city", "other_col", "street"]);
  });

  it("forces 'all' when a broken binding has a requested output column", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["lat_renamed"],
      datasetColumns: LOCATED_DATASET_COLUMNS,
      locationBinding: LOCATION_BINDING,
      locationState: "broken",
    });

    expect(needed).toBe("all");
  });

  it("keeps narrowing ordinary columns when a binding is broken and no output is requested", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["record_id"],
      datasetColumns: LOCATED_DATASET_COLUMNS,
      locationBinding: LOCATION_BINDING,
      locationState: "broken",
    });

    expect(needed).toEqual(["id"]);
  });

  it("forces 'all' when location settings are unread", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["record_id"],
      datasetColumns: LOCATED_DATASET_COLUMNS,
      locationState: "unread-settings",
    });

    expect(needed).toBe("all");
  });

  it("expands uppercase and mixed-case location outputs to exact physical address headers", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["id", "LATITUDE", "Match_Quality"],
      datasetColumns: [
        { id: ID_COL_ID, name: "id", originalName: "id" },
        { id: STREET_ID, name: "street_addr", originalName: "Street_Name" },
        { id: NOTES_ID, name: "notes", originalName: "notes" },
        { id: LAT_ID, name: "latitude", originalName: "latitude" },
        { id: LNG_ID, name: "longitude", originalName: "longitude" },
        { id: MATCH_ID, name: "match_quality", originalName: "location_match" },
      ],
      locationColumns: {
        addressColumnOriginalNames: ["Street_Name"],
        outputColumnNames: {
          latitude: "latitude",
          longitude: "longitude",
          locationMatch: "match_quality",
        },
      },
      locationBinding: LOCATION_BINDING,
    });

    expect(needed).toEqual(["Street_Name", "id"]);
  });

  it("maps an uppercase ordinary renamed alias to its exact physical originalName", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["DISPLAY_STATUS"],
      datasetColumns: [
        { name: "display_status", originalName: "Raw_Status" },
        { name: "id", originalName: "id" },
      ],
    });

    expect(needed).toEqual(["Raw_Status"]);
  });

  it("widens to 'all' on ASCII case-folded ambiguity between two ordinary columns", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["STATUS"],
      datasetColumns: [
        { name: "status", originalName: "status_a" },
        { name: "Status", originalName: "status_b" },
        { name: "id", originalName: "id" },
      ],
    });

    expect(needed).toBe("all");
  });

  it("widens to 'all' on ASCII case-folded ambiguity between an ordinary column and a bound location output", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["LATITUDE"],
      datasetColumns: [
        { id: ID_COL_ID, name: "Latitude", originalName: "raw_lat" },
        { id: STREET_ID, name: "street", originalName: "street" },
        { id: NOTES_ID, name: "notes", originalName: "notes" },
        { id: LAT_ID, name: "latitude", originalName: "latitude" },
        { id: LNG_ID, name: "longitude", originalName: "longitude" },
        {
          id: MATCH_ID,
          name: "location_match",
          originalName: "location_match",
        },
      ],
      locationColumns: {
        addressColumnOriginalNames: ["street"],
        outputColumnNames: {
          latitude: "latitude",
          longitude: "longitude",
          locationMatch: "location_match",
        },
      },
      locationBinding: LOCATION_BINDING,
    });

    expect(needed).toBe("all");
  });

  it("widens to 'all' when a broken binding has an uppercase requested output name", () => {
    const needed = getParquetColumnNamesFromNeeded({
      needed: ["LAT_RENAMED"],
      datasetColumns: LOCATED_DATASET_COLUMNS,
      locationBinding: LOCATION_BINDING,
      locationState: "broken",
    });

    expect(needed).toBe("all");
  });
});
