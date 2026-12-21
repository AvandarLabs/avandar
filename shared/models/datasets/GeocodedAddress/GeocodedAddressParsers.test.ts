import { describe, expect, it } from "vitest";
import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress.ts";

const FOUND_ROW = {
  address_key: "221b baker street, london",
  address_text: "221B Baker Street, London",
  confidence: 0.92,
  created_at: "2026-12-20T10:00:00+00:00",
  dataset_id: "c2400001-0000-4000-8000-000000000001",
  id: "c2700001-0000-4000-8000-000000000001",
  latitude: 51.5238,
  longitude: -0.1586,
  matched_label: "Baker Street",
  matched_level: 0,
  precision: "address" as const,
  source: "provider" as const,
  status: "found" as const,
  updated_at: "2026-12-20T10:00:00+00:00",
  workspace_id: "c2100001-0000-4000-8000-000000000001",
};

const NOT_FOUND_ROW = {
  ...FOUND_ROW,
  address_key: "nowhere lane, london",
  address_text: "Nowhere Lane, London",
  confidence: null,
  id: "c2700002-0000-4000-8000-000000000002",
  latitude: null,
  longitude: null,
  matched_label: null,
  matched_level: null,
  precision: null,
  status: "not_found" as const,
};

describe("GeocodedAddressParsers", () => {
  it("reads a found location's coordinates and precision", () => {
    const model = GeocodedAddressParsers.fromDBReadToModelRead(FOUND_ROW);
    expect([model.latitude, model.longitude, model.precision]).toEqual([
      51.5238,
      -0.1586,
      "address",
    ]);
  });

  it("reads the empty fields of an address that was not found as undefined", () => {
    const model = GeocodedAddressParsers.fromDBReadToModelRead(NOT_FOUND_ROW);
    expect([
      model.latitude,
      model.longitude,
      model.precision,
      model.matchedLevel,
      model.matchedLabel,
      model.confidence,
    ]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("keeps the address key exactly as stored", () => {
    const model = GeocodedAddressParsers.fromDBReadToModelRead(FOUND_ROW);
    expect(model.addressKey).toBe("221b baker street, london");
  });
});
