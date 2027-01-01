import { describe, expect, it } from "vitest";
import { getGeocodePrecisionFromResultTypeAndLevel } from "$/utils/geocoding/getGeocodePrecisionFromResultTypeAndLevel/getGeocodePrecisionFromResultTypeAndLevel.ts";

describe("getGeocodePrecisionFromResultTypeAndLevel", () => {
  it("maps building and amenity result types to address precision", () => {
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "building",
        level: 0,
      }),
    ).toBe("address");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "amenity",
        level: 0,
      }),
    ).toBe("address");
  });

  it("maps street result type to street precision", () => {
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "street",
        level: 0,
      }),
    ).toBe("street");
  });

  it("maps suburb, district, postcode, city, and county to district precision", () => {
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "suburb",
        level: 1,
      }),
    ).toBe("district");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "district",
        level: 1,
      }),
    ).toBe("district");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "postcode",
        level: 1,
      }),
    ).toBe("district");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "city",
        level: 1,
      }),
    ).toBe("district");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "county",
        level: 1,
      }),
    ).toBe("district");
  });

  it("maps state and country result types to region precision", () => {
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "state",
        level: 2,
      }),
    ).toBe("region");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "country",
        level: 2,
      }),
    ).toBe("region");
  });

  it("returns street for unknown or absent result types at level 0", () => {
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: undefined,
        level: 0,
      }),
    ).toBe("street");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "unknown_type",
        level: 0,
      }),
    ).toBe("street");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({ resultType: "", level: 0 }),
    ).toBe("street");
  });

  it("returns district for unknown or absent result types at levels 1 and 2", () => {
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: undefined,
        level: 1,
      }),
    ).toBe("district");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: undefined,
        level: 2,
      }),
    ).toBe("district");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "unknown_type",
        level: 1,
      }),
    ).toBe("district");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "unknown_type",
        level: 2,
      }),
    ).toBe("district");
  });

  it("treats prototype-like result types as unknown at levels 0, 1, and 2", () => {
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "constructor",
        level: 0,
      }),
    ).toBe("street");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "toString",
        level: 0,
      }),
    ).toBe("street");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "__proto__",
        level: 0,
      }),
    ).toBe("street");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "constructor",
        level: 1,
      }),
    ).toBe("district");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "toString",
        level: 2,
      }),
    ).toBe("district");
    expect(
      getGeocodePrecisionFromResultTypeAndLevel({
        resultType: "__proto__",
        level: 2,
      }),
    ).toBe("district");
  });
});
