import { describe, expect, it } from "vitest";
import { createGeocodeChainFromParts } from "@/clients/qetl/QueryMediator/datasetLocations/createGeocodeChainFromParts/createGeocodeChainFromParts";
import type { AddressPartsRow } from "$/utils/geocoding/geocoding.types";

const COUNTRY_NAME = "United Kingdom";

function _createRow(parts: string[]): AddressPartsRow {
  return {
    addressKey: "221b baker street, marylebone, london, england",
    addressText: "221B Baker Street, Marylebone, London, England",
    parts,
  };
}

describe("createGeocodeChainFromParts", () => {
  it("leaves out one more of the most specific columns at each level, up to three levels", () => {
    const chain = createGeocodeChainFromParts({
      row: _createRow(["221B Baker Street", "Marylebone", "London", "England"]),
      countryName: COUNTRY_NAME,
    });
    expect(chain.levels).toEqual([
      {
        level: 0,
        text: "221B Baker Street, Marylebone, London, England, United Kingdom",
      },
      { level: 1, text: "Marylebone, London, England, United Kingdom" },
      { level: 2, text: "London, England, United Kingdom" },
    ]);
  });

  it("starts at the district when the street is blank", () => {
    const chain = createGeocodeChainFromParts({
      row: _createRow(["", "Marylebone", "London"]),
      countryName: COUNTRY_NAME,
    });
    expect(chain.levels).toEqual([
      { level: 1, text: "Marylebone, London, United Kingdom" },
      { level: 2, text: "London, United Kingdom" },
    ]);
  });

  it("keeps the higher level when a blank middle column makes two levels the same", () => {
    const chain = createGeocodeChainFromParts({
      row: _createRow(["221B Baker Street", "", "London"]),
      countryName: COUNTRY_NAME,
    });
    expect(chain.levels).toEqual([
      { level: 0, text: "221B Baker Street, London, United Kingdom" },
      { level: 2, text: "London, United Kingdom" },
    ]);
  });

  it("looks up a one-column address at level 0 only", () => {
    const chain = createGeocodeChainFromParts({
      row: _createRow(["221B Baker Street, London"]),
      countryName: COUNTRY_NAME,
    });
    expect(chain.levels).toEqual([
      { level: 0, text: "221B Baker Street, London, United Kingdom" },
    ]);
  });

  it("has no levels when every column is blank", () => {
    const chain = createGeocodeChainFromParts({
      row: _createRow(["", ""]),
      countryName: COUNTRY_NAME,
    });
    expect(chain.levels).toEqual([]);
  });

  it("adds no country when the country name is blank", () => {
    const chain = createGeocodeChainFromParts({
      row: _createRow(["221B Baker Street"]),
      countryName: "  ",
    });
    expect(chain.levels).toEqual([{ level: 0, text: "221B Baker Street" }]);
  });

  it("keeps the row's address key and address text", () => {
    const row = _createRow(["221B Baker Street"]);
    const chain = createGeocodeChainFromParts({
      row,
      countryName: COUNTRY_NAME,
    });
    expect([chain.addressKey, chain.addressText]).toEqual([
      row.addressKey,
      row.addressText,
    ]);
  });
});
