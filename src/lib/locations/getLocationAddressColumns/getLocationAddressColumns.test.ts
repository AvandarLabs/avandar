import { describe, expect, it } from "vitest";
import { getLocationAddressColumns } from "@/lib/locations/getLocationAddressColumns/getLocationAddressColumns";

const STREET = { id: "street-column", name: "Street address" };
const DISTRICT = { id: "district-column", name: "District" };
const CITY = { id: "city-column", name: "City" };
const NOTES = { id: "notes-column", name: "Notes" };

describe("getLocationAddressColumns", () => {
  it("returns the address columns in the settings' order, not the dataset's", () => {
    const { addressColumns } = getLocationAddressColumns({
      addressColumnIds: [STREET.id, DISTRICT.id],
      columns: [NOTES, DISTRICT, STREET],
    });

    expect(addressColumns).toEqual([STREET, DISTRICT]);
  });

  it("counts one address column that is no longer in the dataset", () => {
    const result = getLocationAddressColumns({
      addressColumnIds: [STREET.id, DISTRICT.id],
      columns: [DISTRICT, NOTES],
    });

    expect(result).toEqual({
      addressColumns: [DISTRICT],
      missingColumnCount: 1,
    });
  });

  it("counts two removed address columns around one that is still there", () => {
    const result = getLocationAddressColumns({
      addressColumnIds: [STREET.id, DISTRICT.id, CITY.id],
      columns: [NOTES, DISTRICT],
    });

    expect(result).toEqual({
      addressColumns: [DISTRICT],
      missingColumnCount: 2,
    });
  });

  it("counts every address column as missing when the dataset has none of them", () => {
    expect(
      getLocationAddressColumns({
        addressColumnIds: [STREET.id, DISTRICT.id],
        columns: [],
      }),
    ).toEqual({ addressColumns: [], missingColumnCount: 2 });
  });

  it("finds a renamed address column by its ID, with its new name", () => {
    const renamedStreet = { ...STREET, name: "Home address" };

    expect(
      getLocationAddressColumns({
        addressColumnIds: [STREET.id],
        columns: [NOTES, renamedStreet],
      }),
    ).toEqual({ addressColumns: [renamedStreet], missingColumnCount: 0 });
  });
});
