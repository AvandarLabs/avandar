import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import {
  LOCATION_MATCH_NOT_FOUND,
  LOCATION_MATCH_PLACED_BY_HAND,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import { createDatasetLocationsSummary } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/createDatasetLocationsSummary/createDatasetLocationsSummary";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Workspace } from "$/models/Workspace/Workspace";

const STORED_AT = "2026-12-20T12:00:00.000Z";

/**
 * A found-location row for a made-up place. Only `status`, `precision`, and
 * `source` matter to the summary.
 */
function _foundLocation(options: {
  status: GeocodedAddress.T["status"];
  precision?: GeocodedAddress.T["precision"];
  source?: GeocodedAddress.T["source"];
}): GeocodedAddress.T {
  const isFound = options.status === "found";
  return Model.make("GeocodedAddress", {
    addressKey: "made-up place",
    addressText: "Made-up place",
    confidence: isFound ? 0.9 : undefined,
    createdAt: STORED_AT,
    datasetId: "7d1e2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b" as Dataset.Id,
    id: "8e9f0a1b-2c3d-4e4f-9a5b-6c7d8e9f0a1b" as GeocodedAddress.Id,
    latitude: isFound ? 51.5081 : undefined,
    longitude: isFound ? -0.0759 : undefined,
    matchedLabel: undefined,
    matchedLevel: isFound ? 0 : undefined,
    precision: options.precision,
    source: options.source ?? "provider",
    status: options.status,
    updatedAt: STORED_AT,
    workspaceId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d" as Workspace.Id,
  });
}

const BINDING = {
  addressColumnIds: ["street-column", "district-column"],
  countryCode: "pe",
  consentedBy: "user-1",
  consentedAt: "2026-12-20T12:00:00+00:00",
};
const COLUMNS = [
  { id: "district-column", name: "District" },
  { id: "street-column", name: "Street address" },
];
const MEMBERS = [
  { userId: "user-1", displayName: "Sam Rivera", fullName: "Samuel Rivera" },
];

function _repeatRow(options: {
  row: GeocodedAddress.T;
  count: number;
}): GeocodedAddress.T[] {
  return Array.from({ length: options.count }, () => {
    return options.row;
  });
}

const FOUND_ADDRESS = _foundLocation({ status: "found", precision: "address" });
const FOUND_DISTRICT = _foundLocation({
  status: "found",
  precision: "district",
});
const NOT_FOUND = _foundLocation({ status: "not_found" });

function _summarize(
  changes: Partial<Parameters<typeof createDatasetLocationsSummary>[0]> = {},
) {
  return createDatasetLocationsSummary({
    binding: BINDING,
    results: [
      ..._repeatRow({ row: FOUND_ADDRESS, count: 23 }),
      ..._repeatRow({ row: FOUND_DISTRICT, count: 69 }),
      NOT_FOUND,
    ],
    columns: COLUMNS,
    members: MEMBERS,
    displayLanguage: "en",
    ...changes,
  });
}

describe("createDatasetLocationsSummary", () => {
  it("counts addresses by match quality, best match first, leaving out empty ones", () => {
    const summary = _summarize();

    expect(summary.matchCounts).toEqual([
      { match: "address", count: 23 },
      { match: "district", count: 69 },
      { match: LOCATION_MATCH_NOT_FOUND, count: 1 },
    ]);
    expect(summary.addressCount).toBe(93);
  });

  it("counts a location placed by hand as placed by hand, whatever its status", () => {
    const summary = _summarize({
      results: [
        _foundLocation({ status: "found", source: "manual" }),
        _foundLocation({ status: "not_found", source: "manual" }),
      ],
    });

    expect(summary.matchCounts).toEqual([
      { match: LOCATION_MATCH_PLACED_BY_HAND, count: 2 },
    ]);
  });

  it("lists the address columns by display name, most specific first", () => {
    expect(_summarize().addressColumnNames).toEqual([
      "Street address",
      "District",
    ]);
    expect(_summarize().missingAddressColumnCount).toBe(0);
  });

  it("counts address columns that are gone from the dataset", () => {
    const summary = _summarize({
      columns: [{ id: "district-column", name: "District" }],
    });

    expect(summary.addressColumnNames).toEqual(["District"]);
    expect(summary.missingAddressColumnCount).toBe(1);
  });

  it("names the country in the reader's language", () => {
    expect(_summarize().countryName).toBe("Peru");
    expect(_summarize({ displayLanguage: "es" }).countryName).toBe("Perú");
  });

  it("names who set it up by display name, then full name, and gives when", () => {
    expect(_summarize().setUpByName).toBe("Sam Rivera");
    expect(
      _summarize({
        members: [
          { userId: "user-1", displayName: "", fullName: "Samuel Rivera" },
        ],
      }).setUpByName,
    ).toBe("Samuel Rivera");
    expect(_summarize().setUpAt).toEqual(new Date("2026-12-20T12:00:00+00:00"));
  });

  it("leaves the name out when the person who set it up is no longer a member", () => {
    expect(_summarize({ members: [] }).setUpByName).toBeUndefined();
  });
});
