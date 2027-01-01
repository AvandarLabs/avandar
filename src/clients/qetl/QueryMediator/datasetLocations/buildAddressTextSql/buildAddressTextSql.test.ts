import { describe, expect, it } from "vitest";
import { buildAddressTextSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressTextSql/buildAddressTextSql";

const STREET_PART_SQL = String.raw`coalesce(trim(regexp_replace(CAST("street" AS VARCHAR), '\s+', ' ', 'g')), '')`;
const CITY_PART_SQL = String.raw`coalesce(trim(regexp_replace(CAST("city" AS VARCHAR), '\s+', ' ', 'g')), '')`;

const JOINED_PARTS_SQL = `NULLIF(concat_ws(', ', NULLIF(${STREET_PART_SQL}, ''), NULLIF(${CITY_PART_SQL}, '')), '')`;
const CONTENT_SQL = `concat_ws('', NULLIF(${STREET_PART_SQL}, ''), NULLIF(${CITY_PART_SQL}, ''))`;
const NON_BLANK_PATTERN = String.raw`[^\x{0009}-\x{000D}\x{0020}\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]`;

describe("buildAddressTextSql", () => {
  it("joins the non-blank parts most specific first, and is null when the parts hold nothing but whitespace", () => {
    expect(buildAddressTextSql(['"street"', '"city"'])).toBe(
      `CASE WHEN regexp_matches(${CONTENT_SQL}, '${NON_BLANK_PATTERN}') THEN ${JOINED_PARTS_SQL} END`,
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
