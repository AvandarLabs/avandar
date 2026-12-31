import { describe, expect, it } from "vitest";
import { buildNonBlankAddressValueSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildNonBlankAddressValueSql/buildNonBlankAddressValueSql";

const NON_BLANK_CLASS_REGEX = /'\[\^(?<characters>[^\]]+)\]'/;

describe("buildNonBlankAddressValueSql", () => {
  it("returns the value itself, unedited, when it holds a non-whitespace character", () => {
    expect(buildNonBlankAddressValueSql('"street"')).toBe(
      String.raw`CASE WHEN regexp_matches("street", '[^\x{0009}-\x{000D}\x{0020}\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]') THEN "street" END`,
    );
  });

  it("calls exactly the characters JavaScript's \\s matches whitespace", () => {
    const sql = buildNonBlankAddressValueSql('"street"');
    const characters = NON_BLANK_CLASS_REGEX.exec(sql)?.groups?.characters;
    expect(characters).toBeDefined();
    const whitespaceRegex = new RegExp(
      `[${characters?.replaceAll("x{", "u{")}]`,
      "u",
    );
    const mismatches = Array.from({ length: 0x10000 }, (_element, index) => {
      return String.fromCodePoint(index);
    }).filter((character) => {
      return whitespaceRegex.test(character) !== /\s/.test(character);
    });

    expect(mismatches).toEqual([]);
  });
});
