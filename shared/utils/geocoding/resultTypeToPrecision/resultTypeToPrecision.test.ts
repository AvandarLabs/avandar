import { describe, expect, it } from "vitest";
import { resultTypeToPrecision } from "$/utils/geocoding/resultTypeToPrecision/resultTypeToPrecision.ts";

describe("resultTypeToPrecision", () => {
  it("maps building and amenity result types to address precision", () => {
    expect(resultTypeToPrecision({ resultType: "building", level: 0 })).toBe(
      "address",
    );
    expect(resultTypeToPrecision({ resultType: "amenity", level: 0 })).toBe(
      "address",
    );
  });

  it("maps street result type to street precision", () => {
    expect(resultTypeToPrecision({ resultType: "street", level: 0 })).toBe(
      "street",
    );
  });

  it("maps suburb, district, postcode, city, and county to district precision", () => {
    expect(resultTypeToPrecision({ resultType: "suburb", level: 1 })).toBe(
      "district",
    );
    expect(resultTypeToPrecision({ resultType: "district", level: 1 })).toBe(
      "district",
    );
    expect(resultTypeToPrecision({ resultType: "postcode", level: 1 })).toBe(
      "district",
    );
    expect(resultTypeToPrecision({ resultType: "city", level: 1 })).toBe(
      "district",
    );
    expect(resultTypeToPrecision({ resultType: "county", level: 1 })).toBe(
      "district",
    );
  });

  it("maps state and country result types to region precision", () => {
    expect(resultTypeToPrecision({ resultType: "state", level: 2 })).toBe(
      "region",
    );
    expect(resultTypeToPrecision({ resultType: "country", level: 2 })).toBe(
      "region",
    );
  });

  it("returns street for unknown or absent result types at level 0", () => {
    expect(resultTypeToPrecision({ resultType: undefined, level: 0 })).toBe(
      "street",
    );
    expect(
      resultTypeToPrecision({ resultType: "unknown_type", level: 0 }),
    ).toBe("street");
    expect(resultTypeToPrecision({ resultType: "", level: 0 })).toBe("street");
  });

  it("returns district for unknown or absent result types at levels 1 and 2", () => {
    expect(resultTypeToPrecision({ resultType: undefined, level: 1 })).toBe(
      "district",
    );
    expect(resultTypeToPrecision({ resultType: undefined, level: 2 })).toBe(
      "district",
    );
    expect(
      resultTypeToPrecision({ resultType: "unknown_type", level: 1 }),
    ).toBe("district");
    expect(
      resultTypeToPrecision({ resultType: "unknown_type", level: 2 }),
    ).toBe("district");
  });

  it("treats prototype-like result types as unknown at levels 0, 1, and 2", () => {
    expect(resultTypeToPrecision({ resultType: "constructor", level: 0 })).toBe(
      "street",
    );
    expect(resultTypeToPrecision({ resultType: "toString", level: 0 })).toBe(
      "street",
    );
    expect(resultTypeToPrecision({ resultType: "__proto__", level: 0 })).toBe(
      "street",
    );
    expect(resultTypeToPrecision({ resultType: "constructor", level: 1 })).toBe(
      "district",
    );
    expect(resultTypeToPrecision({ resultType: "toString", level: 2 })).toBe(
      "district",
    );
    expect(resultTypeToPrecision({ resultType: "__proto__", level: 2 })).toBe(
      "district",
    );
  });
});
