import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_ADDRESS_KEY_BYTES } from "$/utils/geocoding/geocoding.constants";
import {
  createTestClient,
  DATASET_ID,
  FICTION,
  MANUAL_ROW,
  R0,
  R1,
  R2,
  spyConsole,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";

const VALID_PROVIDER_FOUND_ROW: GeocodedAddress.T<"DBRead"> = {
  ...R0,
  status: "found",
  source: "provider",
  latitude: -90,
  longitude: 180,
  precision: "street",
  matched_level: 1,
  matched_label: "Main St",
  confidence: 0.75,
};

const VALID_PROVIDER_NOT_FOUND_ROW: GeocodedAddress.T<"DBRead"> = {
  ...R1,
  status: "not_found",
  source: "provider",
  latitude: null,
  longitude: null,
  precision: null,
  matched_level: null,
  matched_label: null,
  confidence: null,
};

const INVALID_ROW_CASES: ReadonlyArray<{
  label: string;
  row: GeocodedAddress.T<"DBRead">;
}> = [
  {
    label: "found row missing latitude",
    row: { ...MANUAL_ROW, latitude: null },
  },
  {
    label: "found row missing longitude",
    row: { ...MANUAL_ROW, longitude: null },
  },
  {
    label: "found row with NaN latitude",
    row: { ...MANUAL_ROW, latitude: Number.NaN },
  },
  {
    label: "found row with Infinite longitude",
    row: { ...MANUAL_ROW, longitude: Number.POSITIVE_INFINITY },
  },
  {
    label: "found row with latitude above 90",
    row: { ...MANUAL_ROW, latitude: 90.0001 },
  },
  {
    label: "found row with latitude below -90",
    row: { ...MANUAL_ROW, latitude: -90.0001 },
  },
  {
    label: "found row with longitude above 180",
    row: { ...MANUAL_ROW, longitude: 180.0001 },
  },
  {
    label: "found row with longitude below -180",
    row: { ...MANUAL_ROW, longitude: -180.0001 },
  },
  {
    label: "not_found row with manual source",
    row: { ...VALID_PROVIDER_NOT_FOUND_ROW, source: "manual" },
  },
  {
    label: "not_found row carrying latitude",
    row: { ...VALID_PROVIDER_NOT_FOUND_ROW, latitude: FICTION.latitude },
  },
  {
    label: "not_found row carrying precision",
    row: { ...VALID_PROVIDER_NOT_FOUND_ROW, precision: "address" },
  },
  {
    label: "not_found row carrying matched_level",
    row: { ...VALID_PROVIDER_NOT_FOUND_ROW, matched_level: 0 },
  },
  {
    label: "not_found row carrying confidence",
    row: { ...VALID_PROVIDER_NOT_FOUND_ROW, confidence: 0.5 },
  },
  {
    label: "manual row carrying precision",
    row: { ...MANUAL_ROW, precision: "address" },
  },
  {
    label: "manual row carrying matched_level",
    row: { ...MANUAL_ROW, matched_level: 0 },
  },
  {
    label: "manual row carrying confidence",
    row: { ...MANUAL_ROW, confidence: 0.8 },
  },
  {
    label: "provider row with fractional matched_level",
    row: { ...VALID_PROVIDER_FOUND_ROW, matched_level: 1.5 },
  },
  {
    label: "provider row with matched_level above 2",
    row: { ...VALID_PROVIDER_FOUND_ROW, matched_level: 3 },
  },
  {
    label: "provider row with negative matched_level",
    row: { ...VALID_PROVIDER_FOUND_ROW, matched_level: -1 },
  },
  {
    label: "provider row with confidence above 1",
    row: { ...VALID_PROVIDER_FOUND_ROW, confidence: 1.01 },
  },
  {
    label: "provider row with negative confidence",
    row: { ...VALID_PROVIDER_FOUND_ROW, confidence: -0.01 },
  },
  {
    label: "empty address_key",
    row: { ...MANUAL_ROW, address_key: "" },
  },
  {
    label: "whitespace-only address_key",
    row: { ...MANUAL_ROW, address_key: " \t\n " },
  },
  {
    label: "address_key exceeding 2000 UTF-8 bytes",
    row: { ...MANUAL_ROW, address_key: "é".repeat(1_001) },
  },
  {
    label: "whitespace-only address_text",
    row: { ...MANUAL_ROW, address_text: " \t\n " },
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each([
  { mode: "web", desktop: false },
  { mode: "desktop", desktop: true },
])("GeocodedAddressClient row constraints ($mode)", ({ desktop }) => {
  it("accepts boundary coordinates, provider found/not_found, and max-byte keys", async () => {
    const maxKeyRow: GeocodedAddress.T<"DBRead"> = {
      ...R2,
      address_key: "a".repeat(MAX_ADDRESS_KEY_BYTES),
      latitude: 90,
      longitude: -180,
    };
    const pages = [
      [VALID_PROVIDER_FOUND_ROW, VALID_PROVIDER_NOT_FOUND_ROW],
      [maxKeyRow],
    ];
    const harness = createTestClient({ desktop, pages, pageSize: 2 });
    const rows = await harness.readAll();
    expect(rows).toHaveLength(3);
    expect(
      rows.map((row) => {
        return row.status;
      }),
    ).toEqual(["found", "not_found", "found"]);
  });

  it.each(INVALID_ROW_CASES)(
    "rejects DB constraint violation ($label) without leaking markers",
    async ({ row }) => {
      const spies = spyConsole();
      const harness = createTestClient({
        desktop,
        pages: [[row]],
        pageSize: 2,
      });

      const thrown = await harness.client
        .withLogger()
        .getAllByDatasetId({ datasetId: DATASET_ID })
        .catch((error: unknown) => {
          return error;
        });

      expect(thrown).toBeInstanceOf(Error);
      spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
    },
  );
});
