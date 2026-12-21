import { describe, expect, it } from "vitest";
import { MAX_ADDRESS_KEY_BYTES } from "$/utils/geocoding/geocoding.constants.ts";

describe("geocoding constants", () => {
  it("caps address keys at 2000 UTF-8 bytes below the PostgreSQL btree limit", () => {
    expect(MAX_ADDRESS_KEY_BYTES).toBe(2_000);
    expect(MAX_ADDRESS_KEY_BYTES).toBeLessThan(2_704);
  });
});
