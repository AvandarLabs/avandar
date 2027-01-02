import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  LATITUDE_COLUMN,
  LOCATION_MATCH_COLUMN,
  LONGITUDE_COLUMN,
  makeAddressColumn,
  makeSavedSettings,
  SITE_COLUMN,
  STREET_COLUMN,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  columnIdsToOriginalNames,
  listAddressColumnChoices,
  preselectAddressColumns,
} from "@/views/DataManagerApp/FindLocationsModal/addressColumnChoices/addressColumnChoiceHelpers";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

function _columnsNamed(names: readonly string[]): DatasetColumn.T[] {
  return names.map((name, columnIdx) => {
    return makeAddressColumn({ name, columnIdx });
  });
}

function _namesOf(columns: readonly DatasetColumn.T[]): string[] {
  return columns.map(prop("name"));
}

describe("preselectAddressColumns", () => {
  it("picks address-like columns, most specific first", () => {
    const columns = _columnsNamed([
      "City",
      "site",
      "street_address",
      "District",
    ]);

    expect(_namesOf(preselectAddressColumns(columns))).toEqual([
      "street_address",
      "District",
      "City",
    ]);
  });

  it("matches Spanish names with or without accents", () => {
    const columns = _columnsNamed([
      "Región",
      "Dirección",
      "departamento",
      "Ciudad",
    ]);

    expect(_namesOf(preselectAddressColumns(columns))).toEqual([
      "Dirección",
      "Ciudad",
      "departamento",
      "Región",
    ]);
  });

  it("matches whole words only", () => {
    const columns = _columnsNamed(["statement", "regional_manager", "zipCode"]);

    expect(_namesOf(preselectAddressColumns(columns))).toEqual(["zipCode"]);
  });

  it.each([
    "email_address",
    "E-mail address",
    "mail_address",
    "ip_address",
    "Mac Address",
    "web_address",
    "website address",
    "URL address",
    "Dirección de correo electrónico",
  ])("does not pick %s, which names no place", (name) => {
    const columns = _columnsNamed([name, "mailing_address", "city"]);

    expect(_namesOf(preselectAddressColumns(columns))).toEqual([
      "mailing_address",
      "city",
    ]);
  });

  it("keeps at most six columns", () => {
    const columns = _columnsNamed([
      "street",
      "zip",
      "district",
      "city",
      "state",
      "region",
      "calle",
    ]);

    expect(_namesOf(preselectAddressColumns(columns))).toEqual([
      "street",
      "calle",
      "zip",
      "district",
      "city",
      "state",
    ]);
  });
});

describe("listAddressColumnChoices", () => {
  it("leaves out dictionary copies and the saved location columns", () => {
    const districtCopy = makeAddressColumn({
      name: "district_original",
      columnIdx: 7,
      isDictionaryCopy: true,
    });

    const choices = listAddressColumnChoices({
      columns: [
        CITY_COLUMN,
        LATITUDE_COLUMN,
        districtCopy,
        SITE_COLUMN,
        STREET_COLUMN,
        LONGITUDE_COLUMN,
        DISTRICT_COLUMN,
        LOCATION_MATCH_COLUMN,
      ],
      saved: makeSavedSettings(),
    });

    expect(_namesOf(choices)).toEqual(["site", "street", "district", "city"]);
  });

  it("offers every stored column when nothing is saved", () => {
    const choices = listAddressColumnChoices({
      columns: [CITY_COLUMN, SITE_COLUMN],
      saved: undefined,
    });

    expect(_namesOf(choices)).toEqual(["site", "city"]);
  });
});

describe("columnIdsToOriginalNames", () => {
  it("returns stored names in the chosen order and skips unknown ids", () => {
    const names = columnIdsToOriginalNames({
      columnIds: [
        DISTRICT_COLUMN.id,
        makeAddressColumn({ name: "gone", columnIdx: 9 }).id,
        STREET_COLUMN.id,
      ],
      columns: [SITE_COLUMN, STREET_COLUMN, DISTRICT_COLUMN, CITY_COLUMN],
    });

    expect(names).toEqual(["district", "street"]);
  });
});
