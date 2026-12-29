import { Model } from "@avandar/models";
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
  it("returns a found location with its coordinates and precision", () => {
    const model = GeocodedAddressParsers.fromDBReadToModelRead(FOUND_ROW);
    expect([model.latitude, model.longitude, model.precision]).toEqual([
      51.5238,
      -0.1586,
      "address",
    ]);
  });

  it("leaves the empty fields of an address that was not found as undefined", () => {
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

  it("serializes explicit undefined nullable fields as null on update while omitting absent fields", () => {
    const databaseRow = GeocodedAddressParsers.fromModelUpdateToDBUpdate({
      confidence: undefined,
      latitude: undefined,
      longitude: undefined,
      matchedLabel: undefined,
      matchedLevel: undefined,
      precision: undefined,
      status: "not_found",
    });

    expect(databaseRow).toEqual({
      confidence: null,
      latitude: null,
      longitude: null,
      matched_label: null,
      matched_level: null,
      precision: null,
      status: "not_found",
    });
    expect("address_key" in databaseRow).toBe(false);
    expect("updated_at" in databaseRow).toBe(false);
  });

  it("serializes explicit undefined nullable fields as null on insert while omitting absent optional fields", () => {
    const notFoundModel =
      GeocodedAddressParsers.fromDBReadToModelRead(NOT_FOUND_ROW);
    const databaseRow = GeocodedAddressParsers.fromModelInsertToDBInsert(
      Model.make("GeocodedAddress", {
        addressKey: notFoundModel.addressKey,
        addressText: notFoundModel.addressText,
        confidence: undefined,
        datasetId: notFoundModel.datasetId,
        latitude: undefined,
        longitude: undefined,
        matchedLabel: undefined,
        matchedLevel: undefined,
        precision: undefined,
        source: notFoundModel.source,
        status: notFoundModel.status,
        workspaceId: notFoundModel.workspaceId,
      }),
    );

    expect(databaseRow).toEqual({
      address_key: notFoundModel.addressKey,
      address_text: notFoundModel.addressText,
      confidence: null,
      dataset_id: notFoundModel.datasetId,
      latitude: null,
      longitude: null,
      matched_label: null,
      matched_level: null,
      precision: null,
      source: "provider",
      status: "not_found",
      workspace_id: notFoundModel.workspaceId,
    });
    expect("id" in databaseRow).toBe(false);
    expect("created_at" in databaseRow).toBe(false);
    expect("updated_at" in databaseRow).toBe(false);
  });
});
