import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { COUNTRY_CODES } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryCodes";
import {
  makeCountryOptionsFromLanguage,
  getCountryNameFromCodeAndLanguage,
} from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryOptionHelpers";

describe("getCountryNameFromCodeAndLanguage", () => {
  it("names a country in the given language", () => {
    expect(
      getCountryNameFromCodeAndLanguage({ countryCode: "pe", language: "es" }),
    ).toBe("Perú");
    expect(
      getCountryNameFromCodeAndLanguage({ countryCode: "pe", language: "en" }),
    ).toBe("Peru");
  });
});

describe("makeCountryOptionsFromLanguage", () => {
  it("offers every country by its name, sorted by name", () => {
    const options = makeCountryOptionsFromLanguage("en");
    const labels = options.map(prop("label"));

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
