import { makeGeoapifySearchParamsFromGeocodeSearchInput } from "@sbfn/geocode/createGeoapifyGeocoder/makeGeoapifySearchParamsFromGeocodeSearchInput/makeGeoapifySearchParamsFromGeocodeSearchInput.ts";
import { describe, expect, it } from "vitest";

describe("makeGeoapifySearchParamsFromGeocodeSearchInput", () => {
  it("trims address text and sets worldwide bias without credentials", () => {
    const input = Object.freeze({
      text: "  Av. Tomás Valle 631, Perú  ",
      lang: "es",
    });
    expect(
      Object.fromEntries(makeGeoapifySearchParamsFromGeocodeSearchInput(input)),
    ).toEqual({
      text: "Av. Tomás Valle 631, Perú",
      lang: "es",
      limit: "5",
      format: "json",
      bias: "countrycode:none",
    });
  });
});
