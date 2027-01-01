import { describe, expect, it } from "vitest";
import {
  MAX_ADDRESS_KEY_BYTES,
  MAX_GEOCODE_TEXT_BYTES,
} from "$/utils/geocoding/geocoding.constants.ts";

describe("geocoding constants", () => {
  it("keeps the address-key byte cap below the PostgreSQL btree limit", () => {
    expect(MAX_ADDRESS_KEY_BYTES).toBeLessThan(2_704);
  });

  it("accommodates a 2,000-byte key plus a country suffix within the text byte cap", () => {
    const countrySuffixBytes = new TextEncoder().encode(
      ", United States Minor Outlying Islands",
    ).byteLength;

    expect(MAX_GEOCODE_TEXT_BYTES).toBe(2_500);
    expect(MAX_ADDRESS_KEY_BYTES + countrySuffixBytes).toBeLessThanOrEqual(
      MAX_GEOCODE_TEXT_BYTES,
    );
  });
});
