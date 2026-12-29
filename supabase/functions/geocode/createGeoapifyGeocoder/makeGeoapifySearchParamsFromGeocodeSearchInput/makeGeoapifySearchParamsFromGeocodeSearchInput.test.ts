import { makeGeoapifySearchParamsFromGeocodeSearchInput } from "@sbfn/geocode/createGeoapifyGeocoder/makeGeoapifySearchParamsFromGeocodeSearchInput/makeGeoapifySearchParamsFromGeocodeSearchInput.ts";
import { describe, expect, it } from "vitest";

describe("makeGeoapifySearchParamsFromGeocodeSearchInput", () => {
  it("trims address text and sets worldwide bias without credentials or filter", () => {
    const input = Object.freeze({
      text: "  Av. Tomás Valle 631, Perú  ",
      lang: "es",
    });
    const params = makeGeoapifySearchParamsFromGeocodeSearchInput(input);
    expect(params.has("filter")).toBe(false);
    expect(Object.fromEntries(params)).toEqual({
      text: "Av. Tomás Valle 631, Perú",
      lang: "es",
      limit: "5",
      format: "json",
      bias: "countrycode:none",
    });
  });

  it("sets a hard country filter while keeping worldwide bias by default", () => {
    const params = makeGeoapifySearchParamsFromGeocodeSearchInput(
      Object.freeze({
        text: "Av. Tomás Valle 631",
        lang: "es",
        countryCode: "pe",
      }),
    );
    expect(params.get("filter")).toBe("countrycode:pe");
    expect(params.get("lang")).toBe("es");
    expect(params.get("bias")).toBe("countrycode:none");
  });

  it("keeps a valid bias box rectangle alongside a hard country filter", () => {
    const params = makeGeoapifySearchParamsFromGeocodeSearchInput(
      Object.freeze({
        text: "Av. Tomás Valle 631",
        lang: "es",
        countryCode: "pe",
        biasBox: { west: -77.2, south: -12.2, east: -76.9, north: -11.9 },
      }),
    );
    expect(params.get("filter")).toBe("countrycode:pe");
    expect(params.get("bias")).toBe("rect:-77.2,-12.2,-76.9,-11.9");
  });
});
