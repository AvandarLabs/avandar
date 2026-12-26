import { describe, expect, it } from "vitest";
import { MAX_ADDRESS_KEY_BYTES } from "$/utils/geocoding/geocoding.constants.ts";

describe("geocoding constants", () => {
  it("keeps the address-key byte cap below the PostgreSQL btree limit", () => {
    expect(MAX_ADDRESS_KEY_BYTES).toBeLessThan(2_704);
  });
});
