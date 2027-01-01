/**
 * Runs the address text expression against real DuckDB to pin which rows have
 * no address, and that the bytes of the others are unchanged. Text is read as
 * hex because the driver drops a leading byte order mark from a string.
 */

import { describe, expect, it } from "vitest";
import { buildAddressTextSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressTextSql/buildAddressTextSql";
import { withDuckDb } from "../../../../../../tests/integration/queries/executedDuckDb";

const BOM_SQL = "chr(65279)";
const NULL_SQL = "NULL::VARCHAR";

async function _readAddressTextHex(
  partSqls: readonly string[],
): Promise<unknown> {
  return await withDuckDb(async (connection) => {
    const columnSqls = partSqls.map((_partSql, index) => {
      return `"part_${index}"`;
    });
    const selectList = partSqls
      .map((partSql, index) => {
        return `${partSql} AS "part_${index}"`;
      })
      .join(", ");
    const result = await connection.runAndReadAll(
      `SELECT hex(${buildAddressTextSql(columnSqls)}) AS address_hex
        FROM (SELECT ${selectList})`,
    );
    return result.getRowObjects()[0]?.address_hex;
  });
}

describe("buildAddressTextSql, executed", () => {
  it.each([
    ["one byte order mark", [BOM_SQL]],
    ["two byte order marks", [BOM_SQL, BOM_SQL]],
    ["six byte order marks", Array<string>(6).fill(BOM_SQL)],
    ["byte order marks beside nulls", [BOM_SQL, NULL_SQL, BOM_SQL]],
    ["two nulls", [NULL_SQL, NULL_SQL]],
  ])("gives no address for %s", async (_name, partSqls) => {
    expect(await _readAddressTextHex(partSqls)).toBeNull();
  });

  it.each([
    ["before", [BOM_SQL, "'York'"], "EFBBBF2C20596F726B"],
    ["after", ["'York'", BOM_SQL], "596F726B2C20EFBBBF"],
  ])(
    "keeps the bytes of a byte order mark %s a named part",
    async (_name, partSqls, addressHex) => {
      expect(await _readAddressTextHex(partSqls)).toBe(addressHex);
    },
  );
});
