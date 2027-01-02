/**
 * Unit tests for `LocationLookup`, verifying match labels, RFC-4180 CSV
 * serialization, deterministic PII-free projection stamps, and unread sentinel.
 */

import { describe, expect, it } from "vitest";
import {
  LOCATION_MATCH_NOT_FOUND,
  LOCATION_MATCH_PLACED_BY_HAND,
  LocationLookup,
  UNREAD_LOCATIONS_STAMP,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";

const WORKSPACE_ID = "10000000-0000-4000-8000-000000000001" as Workspace.Id;
const DATASET_ID = "20000000-0000-4000-8000-000000000001" as Dataset.Id;
const USER_ID = "30000000-0000-4000-8000-000000000001" as User.Id;
const BINDING_ID =
  "40000000-0000-4000-8000-000000000001" as DatasetGeocodingBinding.Id;
const STREET_ID = "50000000-0000-4000-8000-000000000001" as DatasetColumn.Id;
const CITY_ID = "50000000-0000-4000-8000-000000000002" as DatasetColumn.Id;
const LAT_ID = "50000000-0000-4000-8000-000000000003" as DatasetColumn.Id;
const LNG_ID = "50000000-0000-4000-8000-000000000004" as DatasetColumn.Id;
const MATCH_ID = "50000000-0000-4000-8000-000000000005" as DatasetColumn.Id;

const ROW_A_ID = "60000000-0000-4000-8000-000000000001" as GeocodedAddress.Id;
const ROW_B_ID = "60000000-0000-4000-8000-000000000002" as GeocodedAddress.Id;
const ROW_C_ID = "60000000-0000-4000-8000-000000000003" as GeocodedAddress.Id;

function _makeBinding(
  overrides?: Partial<DatasetGeocodingBinding.T>,
): DatasetGeocodingBinding.T {
  return {
    __type: "DatasetGeocodingBinding",
    id: BINDING_ID,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressColumnIds: [STREET_ID, CITY_ID],
    countryCode: "co",
    language: "es",
    consentedAt: "2026-01-01T00:00:00.000Z",
    consentedBy: USER_ID,
    latitudeColumnId: LAT_ID,
    longitudeColumnId: LNG_ID,
    matchColumnId: MATCH_ID,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function _makeLocationColumns(
  overrides?: Partial<DatasetLocationColumns>,
): DatasetLocationColumns {
  return {
    addressColumnOriginalNames: ["street", "city"],
    outputColumnNames: {
      latitude: "latitude",
      longitude: "longitude",
      locationMatch: "location_match",
    },
    ...overrides,
  };
}

function _makeAddress(
  overrides?: Partial<GeocodedAddress.T>,
): GeocodedAddress.T {
  return {
    __type: "GeocodedAddress",
    id: ROW_A_ID,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressKey: "123 main st, bogota",
    addressText: "123 Main St, Bogota",
    status: "found",
    source: "provider",
    latitude: 4.6097,
    longitude: -74.0817,
    precision: "address",
    matchedLabel: "123 Main St, Bogota, CO",
    matchedLevel: 0,
    confidence: 0.95,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T01:00:00.000Z",
    ...overrides,
  };
}

describe("LocationLookup.toLocationMatch", () => {
  it("maps manual, not_found, and provider precision rows to expected labels", () => {
    expect(LOCATION_MATCH_PLACED_BY_HAND).toBe("placed by hand");
    expect(LOCATION_MATCH_NOT_FOUND).toBe("not found");

    expect(
      LocationLookup.toLocationMatch(
        _makeAddress({
          source: "manual",
          status: "found",
          precision: undefined,
        }),
      ),
    ).toBe(LOCATION_MATCH_PLACED_BY_HAND);

    expect(
      LocationLookup.toLocationMatch(
        _makeAddress({
          source: "provider",
          status: "not_found",
          latitude: undefined,
          longitude: undefined,
          precision: undefined,
        }),
      ),
    ).toBe(LOCATION_MATCH_NOT_FOUND);

    expect(
      LocationLookup.toLocationMatch(_makeAddress({ precision: "street" })),
    ).toBe("street");
  });
});

describe("LocationLookup.buildCsvText", () => {
  it("writes the header line for an empty address list", () => {
    expect(LocationLookup.buildCsvText([])).toBe(
      "address_key,latitude,longitude,location_match",
    );
  });

  it("serializes commas, quotes, CR/LF, zero coordinates, and missing values", () => {
    const csv = LocationLookup.buildCsvText([
      _makeAddress({
        id: ROW_A_ID,
        addressKey: 'apt 4, "north"\r\nwing',
        latitude: 0,
        longitude: 0,
        source: "manual",
        precision: undefined,
      }),
      _makeAddress({
        id: ROW_B_ID,
        addressKey: "789 ghost rd",
        status: "not_found",
        latitude: undefined,
        longitude: undefined,
        precision: undefined,
      }),
    ]);

    expect(csv).toBe(
      [
        "address_key,latitude,longitude,location_match",
        '"apt 4, ""north""\r\nwing",0,0,placed by hand',
        "789 ghost rd,,,not found",
      ].join("\n"),
    );
  });
});

describe("LocationLookup.buildStamp", () => {
  it("is distinct from UNREAD_LOCATIONS_STAMP even when addresses are empty", () => {
    const emptyStamp = LocationLookup.buildStamp({
      binding: _makeBinding(),
      locationColumns: _makeLocationColumns(),
      addresses: [],
    });

    expect(UNREAD_LOCATIONS_STAMP).toBe("unread");
    expect(emptyStamp).not.toBe(UNREAD_LOCATIONS_STAMP);
  });

  it("is deterministic regardless of input address array order", () => {
    const rowA = _makeAddress({
      id: ROW_A_ID,
      updatedAt: "2026-01-01T01:00:00Z",
    });
    const rowB = _makeAddress({
      id: ROW_B_ID,
      addressKey: "456 oak ave",
      updatedAt: "2026-01-01T02:00:00Z",
    });

    const stampAB = LocationLookup.buildStamp({
      binding: _makeBinding(),
      locationColumns: _makeLocationColumns(),
      addresses: [rowA, rowB],
    });
    const stampBA = LocationLookup.buildStamp({
      binding: _makeBinding(),
      locationColumns: _makeLocationColumns(),
      addresses: [rowB, rowA],
    });

    expect(stampAB).toBe(stampBA);
  });

  it("changes on add, update, manual placement, clear, rename, and rebind", () => {
    const binding = _makeBinding();
    const locationColumns = _makeLocationColumns();
    const rowA = _makeAddress({ id: ROW_A_ID });
    const rowB = _makeAddress({ id: ROW_B_ID, addressKey: "456 oak ave" });

    const base = LocationLookup.buildStamp({
      binding,
      locationColumns,
      addresses: [rowA],
    });
    const afterAdd = LocationLookup.buildStamp({
      binding,
      locationColumns,
      addresses: [rowA, rowB],
    });
    const afterUpdate = LocationLookup.buildStamp({
      binding,
      locationColumns,
      addresses: [
        _makeAddress({ id: ROW_A_ID, updatedAt: "2026-01-02T00:00:00.000Z" }),
      ],
    });
    const afterManual = LocationLookup.buildStamp({
      binding,
      locationColumns,
      addresses: [
        _makeAddress({
          id: ROW_A_ID,
          source: "manual",
          precision: undefined,
        }),
      ],
    });
    const afterClear = LocationLookup.buildStamp({
      binding,
      locationColumns,
      addresses: [],
    });
    const afterRename = LocationLookup.buildStamp({
      binding,
      locationColumns: _makeLocationColumns({
        outputColumnNames: {
          latitude: "lat_renamed",
          longitude: "longitude",
          locationMatch: "location_match",
        },
      }),
      addresses: [rowA],
    });
    const afterRebind = LocationLookup.buildStamp({
      binding: _makeBinding({ countryCode: "pe" }),
      locationColumns,
      addresses: [rowA],
    });

    const stamps = [
      base,
      afterAdd,
      afterUpdate,
      afterManual,
      afterClear,
      afterRename,
      afterRebind,
    ];
    expect(new Set(stamps).size).toBe(stamps.length);
  });

  it("distinguishes equal-count replacements with identical maximum timestamps", () => {
    const sharedMax = "2026-01-01T05:00:00.000Z";
    const rowA = _makeAddress({ id: ROW_A_ID, updatedAt: sharedMax });
    const rowB = _makeAddress({
      id: ROW_B_ID,
      addressKey: "456 oak ave",
      updatedAt: "2026-01-01T01:00:00.000Z",
    });
    const rowBUpdated = _makeAddress({
      id: ROW_B_ID,
      addressKey: "456 oak ave",
      updatedAt: "2026-01-01T02:00:00.000Z",
    });
    const rowC = _makeAddress({
      id: ROW_C_ID,
      addressKey: "789 elm st",
      updatedAt: "2026-01-01T01:00:00.000Z",
    });

    const first = LocationLookup.buildStamp({
      binding: _makeBinding(),
      locationColumns: _makeLocationColumns(),
      addresses: [rowA, rowB],
    });
    const replacedId = LocationLookup.buildStamp({
      binding: _makeBinding(),
      locationColumns: _makeLocationColumns(),
      addresses: [rowA, rowC],
    });
    const updatedNonMax = LocationLookup.buildStamp({
      binding: _makeBinding(),
      locationColumns: _makeLocationColumns(),
      addresses: [rowA, rowBUpdated],
    });

    expect(first).not.toBe(replacedId);
    expect(first).not.toBe(updatedNonMax);
  });

  it("omits address text, keys, labels, and coordinates from the stamp", () => {
    const secretAddress = _makeAddress({
      addressKey: "secret-key-999-elm",
      addressText: "999 Secret Elm Avenue",
      matchedLabel: "Secret Matched Label",
      latitude: 12.345678,
      longitude: -98.765432,
    });

    const stamp = LocationLookup.buildStamp({
      binding: _makeBinding(),
      locationColumns: _makeLocationColumns(),
      addresses: [secretAddress],
    });

    expect(stamp).not.toContain("secret-key-999-elm");
    expect(stamp).not.toContain("999 Secret Elm Avenue");
    expect(stamp).not.toContain("Secret Matched Label");
    expect(stamp).not.toContain("12.345678");
    expect(stamp).not.toContain("-98.765432");
  });
});

describe("LocationLookup.digestStamp", () => {
  it("has one short length and differs whenever the stamp does", async () => {
    const buildStamp = (status: GeocodedAddress.T["status"]) => {
      return LocationLookup.buildStamp({
        binding: _makeBinding(),
        locationColumns: _makeLocationColumns(),
        addresses: [_makeAddress({ status })],
      });
    };
    const found = await LocationLookup.digestStamp(buildStamp("found"));

    expect(found).toMatch(/^[0-9a-f]{64}$/);
    expect(await LocationLookup.digestStamp(buildStamp("found"))).toBe(found);
    expect(await LocationLookup.digestStamp(buildStamp("not_found"))).not.toBe(
      found,
    );
  });
});
