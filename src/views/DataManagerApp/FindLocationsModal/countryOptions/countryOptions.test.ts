import { describe, expect, it } from "vitest";
import { COUNTRY_CODES } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryCodes";
import {
  buildCountryOptions,
  countryCodeToName,
} from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryOptions";

describe("countryCodeToName", () => {
  it("names a country in the given language", () => {
    expect(countryCodeToName({ countryCode: "pe", language: "es" })).toBe(
      "Perú",
    );
    expect(countryCodeToName({ countryCode: "pe", language: "en" })).toBe(
      "Peru",
    );
  });
});

describe("buildCountryOptions", () => {
  it("offers every country by its name, sorted by name", () => {
    const options = buildCountryOptions("en");
    const labels = options.map((option) => {
      return option.label;
    });

    expect(options).toContainEqual({ value: "pe", label: "Peru" });
    expect(options).toHaveLength(COUNTRY_CODES.length);
    expect(labels).toEqual(
      labels.toSorted((first, second) => {
        return first.localeCompare(second, "en");
      }),
    );
  });
});

describe("COUNTRY_CODES", () => {
  it("holds unique two-letter lowercase codes", () => {
    expect(
      COUNTRY_CODES.every((countryCode) => {
        return /^[a-z]{2}$/.test(countryCode);
      }),
    ).toBe(true);
    expect(new Set(COUNTRY_CODES).size).toBe(COUNTRY_CODES.length);
  });
});
