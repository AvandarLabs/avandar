import { describe, expect, it } from "vitest";
import { buildAddressTextSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressTextSql/buildAddressTextSql";

const STREET_PART_SQL = String.raw`coalesce(trim(regexp_replace(CAST("street" AS VARCHAR), '\s+', ' ', 'g')), '')`;
const CITY_PART_SQL = String.raw`coalesce(trim(regexp_replace(CAST("city" AS VARCHAR), '\s+', ' ', 'g')), '')`;

describe("buildAddressTextSql", () => {
  it("joins the non-blank parts most specific first, and is null when all are blank", () => {
    expect(buildAddressTextSql(['"street"', '"city"'])).toBe(
      `NULLIF(concat_ws(', ', NULLIF(${STREET_PART_SQL}, ''), NULLIF(${CITY_PART_SQL}, '')), '')`,
    );
  });

  it("refuses an empty list of columns", () => {
    expect(() => {
      return buildAddressTextSql([]);
    }).toThrow("Expected 1 to 6 address columns, got 0");
  });

  it("refuses more than six columns", () => {
    const sevenColumnSqls = Array.from({ length: 7 }, (_element, index) => {
      return `"column_${index}"`;
    });
    expect(() => {
      return buildAddressTextSql(sevenColumnSqls);
    }).toThrow("Expected 1 to 6 address columns, got 7");
  });
});
