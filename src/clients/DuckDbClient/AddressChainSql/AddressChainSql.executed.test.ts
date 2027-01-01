/**
 * Executes `AddressChainSql.buildDistinctAddresses` and
 * `AddressChainSql.buildRowCount` against real DuckDB Parquet fixtures to
 * verify stored-key equivalence, exact row counts, deterministic
 * representatives, positional blank parts, and long/hostile values.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { quoteSqlLiteral } from "@avandar/utils/sql";
import { describe, expect, it } from "vitest";
import { AddressChainSql } from "@/clients/DuckDbClient/AddressChainSql/AddressChainSql";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import { withDuckDb } from "../../../../tests/integration/queries/executedDuckDb";

type CollectedParquetResult = {
  distinctRows: Array<Record<string, unknown>>;
  rowCount: number;
};

const CORE_PARQUET_ROWS_SQL = `SELECT * FROM (VALUES
  (1, 12, '  MaIN' || chr(9) || ' St ', ' YORK '),
  (2, 12, 'main  st', 'york'),
  (3, NULL::INTEGER, '', 'York'),
  (4, NULL::INTEGER, NULL::VARCHAR, ' ' || chr(9) || ' '),
  (5, 789, 'Ghost Rd', 'Quito'),
  (6, 999, 'Unseen Ln', 'Cusco')
) AS t(row_id, house_number, street, city)`;

async function _collectFromParquet(
  options: Readonly<{
    storedSql: string;
    addressColumnOriginalNames: readonly string[];
  }>,
): Promise<CollectedParquetResult> {
  const dir = mkdtempSync(path.join(tmpdir(), "ava-address-chain-"));
  try {
    return await withDuckDb(async (connection) => {
      const parquetPath = path.join(dir, "fixture.parquet");
      const relationSql = `read_parquet(${quoteSqlLiteral(parquetPath)})`;
      await connection.run(
        `COPY (${options.storedSql}) TO ${quoteSqlLiteral(parquetPath)} (FORMAT PARQUET)`,
      );
      const distinctSql = AddressChainSql.buildDistinctAddresses({
        relationSql,
        addressColumnOriginalNames: options.addressColumnOriginalNames,
      });
      const countSql = AddressChainSql.buildRowCount(relationSql);
      const distinctRows = (
        await connection.runAndReadAll(distinctSql)
      ).getRowObjects();
      const countRows = (
        await connection.runAndReadAll(countSql)
      ).getRowObjects();
      return {
        distinctRows,
        rowCount: Number(countRows[0]?.row_count ?? 0),
      };
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("AddressChainSql, executed", () => {
  it("groups ordered mixed-type inputs, preserves positional blanks, drops blank keys, and counts all rows", async () => {
    const { distinctRows, rowCount } = await _collectFromParquet({
      storedSql: CORE_PARQUET_ROWS_SQL,
      addressColumnOriginalNames: ["house_number", "street", "city"],
    });

    const keys = distinctRows.map((row) => {
      return String(row.address_key);
    });
    expect(keys).toContain("12, main st, york");
    expect(
      keys.filter((key) => {
        return key === "12, main st, york";
      }),
    ).toHaveLength(1);
    expect(keys).toEqual([
      "12, main st, york",
      "789, ghost rd, quito",
      "999, unseen ln, cusco",
      "york",
    ]);
    expect(keys).not.toContain("");
    expect(distinctRows).toHaveLength(4);

    const nonBlankTotal = distinctRows.reduce((sum, row) => {
      return sum + Number(row.row_count);
    }, 0);
    expect(nonBlankTotal).toBe(5);
    expect(rowCount).toBe(6);

    const mainRow = distinctRows.find((row) => {
      return row.address_key === "12, main st, york";
    });
    expect(mainRow).toEqual({
      address_key: "12, main st, york",
      address_text: "12, MaIN St, YORK",
      part_0: "12",
      part_1: "MaIN St",
      part_2: "YORK",
      row_count: 2n,
    });

    const yorkRow = distinctRows.find((row) => {
      return row.address_key === "york";
    });
    expect(yorkRow).toEqual({
      address_key: "york",
      address_text: "York",
      part_0: "",
      part_1: "",
      part_2: "York",
      row_count: 1n,
    });
  });

  it("picks the same representative text and parts regardless of physical row order", async () => {
    const forwardSql = `SELECT * FROM (VALUES
      (1, 12, '  MaIN' || chr(9) || ' St ', ' YORK '),
      (2, 12, 'main  st', 'york'),
      (3, NULL::INTEGER, 'York', ''),
      (4, NULL::INTEGER, '', 'York')
    ) AS t(row_id, house_number, street, city)`;
    const reversedSql = `SELECT * FROM (VALUES
      (4, NULL::INTEGER, '', 'York'),
      (3, NULL::INTEGER, 'York', ''),
      (2, 12, 'main  st', 'york'),
      (1, 12, '  MaIN' || chr(9) || ' St ', ' YORK ')
    ) AS t(row_id, house_number, street, city)`;
    const columns = ["house_number", "street", "city"];

    const forward = await _collectFromParquet({
      storedSql: forwardSql,
      addressColumnOriginalNames: columns,
    });
    const reversed = await _collectFromParquet({
      storedSql: reversedSql,
      addressColumnOriginalNames: columns,
    });

    expect(reversed.distinctRows).toEqual(forward.distinctRows);
    expect(forward.distinctRows).toEqual([
      {
        address_key: "12, main st, york",
        address_text: "12, MaIN St, YORK",
        part_0: "12",
        part_1: "MaIN St",
        part_2: "YORK",
        row_count: 2n,
      },
      {
        address_key: "york",
        address_text: "York",
        part_0: "",
        part_1: "",
        part_2: "York",
        row_count: 2n,
      },
    ]);
    expect(forward.rowCount).toBe(4);
    expect(reversed.rowCount).toBe(4);
  });

  it("returns zero distinct keys and the full physical count for an all-blank file", async () => {
    const { distinctRows, rowCount } = await _collectFromParquet({
      storedSql: `SELECT * FROM (VALUES
        (1, NULL::INTEGER, '', ' '),
        (2, NULL::INTEGER, ' ' || chr(9) || ' ', NULL::VARCHAR),
        (3, NULL::INTEGER, chr(10) || '  ', chr(13) || chr(9))
      ) AS t(row_id, house_number, street, city)`,
      addressColumnOriginalNames: ["house_number", "street", "city"],
    });

    expect(distinctRows).toEqual([]);
    expect(rowCount).toBe(3);
  });

  it("treats U+FEFF BOM-only and Unicode-whitespace-only cells as blank while keeping ordinary addresses", async () => {
    const { distinctRows, rowCount } = await _collectFromParquet({
      storedSql: `SELECT * FROM (VALUES
        (1, chr(65279)),
        (2, chr(160)),
        (3, chr(12288)),
        (4, '10 Downing St')
      ) AS t(row_id, street)`,
      addressColumnOriginalNames: ["street"],
    });

    expect(rowCount).toBe(4);
    expect(distinctRows).toEqual([
      {
        address_key: "10 downing st",
        address_text: "10 Downing St",
        part_0: "10 Downing St",
        row_count: 1n,
      },
    ]);
  });

  it("treats every JavaScript whitespace character as blank, alone and combined", async () => {
    const whitespaceCodePoints = Array.from(
      { length: 0xffff },
      (_element, index) => {
        return index + 1;
      },
    ).filter((codePoint) => {
      return /\s/.test(String.fromCodePoint(codePoint));
    });
    const cellSqls = whitespaceCodePoints.map((codePoint) => {
      return `(chr(${codePoint}))`;
    });
    const { distinctRows, rowCount } = await _collectFromParquet({
      storedSql: `SELECT * FROM (VALUES
        ${cellSqls.join(", ")}, (chr(65279) || ' ' || chr(160))
      ) AS t(street)`,
      addressColumnOriginalNames: ["street"],
    });

    expect(whitespaceCodePoints).toHaveLength(25);
    expect(rowCount).toBe(26);
    expect(distinctRows).toEqual([]);
  });

  it("preserves nonblank address keys and texts that contain non-ASCII whitespace or a BOM", async () => {
    const preserved = await withDuckDb(async (connection) => {
      await connection.run(`CREATE TABLE addresses AS SELECT * FROM (VALUES
        (chr(65279) || '10' || chr(160) || 'Downing St', NULL),
        (chr(160) || '221B' || chr(12288) || 'Baker St' || chr(160), ''),
        ('5' || chr(8232) || 'Mill Ln' || chr(65279), NULL),
        (chr(65279), 'York')
      ) AS t(street, city)`);
      const distinctSql = AddressChainSql.buildDistinctAddresses({
        relationSql: "addresses",
        addressColumnOriginalNames: ["street", "city"],
      });
      // Compare inside DuckDB: reading text into JavaScript drops a leading
      // BOM, so a changed key could look the same here.
      const reader = await connection.runAndReadAll(`SELECT stored.label
        FROM (VALUES
          ('leading BOM', chr(65279) || '10' || chr(160) || 'Downing St'),
          ('inner wide space', '221B' || chr(12288) || 'Baker St'),
          ('trailing BOM', '5' || chr(8232) || 'Mill Ln' || chr(65279)),
          ('BOM-only part', chr(65279) || ', York')
        ) AS stored(label, address_text)
        JOIN (${distinctSql}) AS collected
          ON collected.address_text = stored.address_text
          AND collected.address_key = lower(stored.address_text)`);
      return reader.getRows().flat();
    });

    expect(preserved).toHaveSameMembers([
      "leading BOM",
      "inner wide space",
      "trailing BOM",
      "BOM-only part",
    ]);
  });

  it("returns zero distinct keys and row count zero for an empty Parquet file", async () => {
    const { distinctRows, rowCount } = await _collectFromParquet({
      storedSql: `SELECT
        CAST(NULL AS INTEGER) AS house_number,
        CAST(NULL AS VARCHAR) AS street,
        CAST(NULL AS VARCHAR) AS city
      WHERE false`,
      addressColumnOriginalNames: ["house_number", "street", "city"],
    });

    expect(distinctRows).toEqual([]);
    expect(rowCount).toBe(0);
  });

  it("groups quoted and non-ASCII addresses into normalized keys with representative values", async () => {
    const { distinctRows, rowCount } = await _collectFromParquet({
      storedSql: `SELECT * FROM (VALUES
        (1, 'The "Grand" Plaza', 'O''Brien''s Lane'),
        (2, 'Calle Peña  45', 'Bogotá'),
        (3, '  CALLE PEÑA 45 ', 'BOGOTÁ'),
        (4, 'München Str.', '東京')
      ) AS t(row_id, "Street ""A""", "City Name")`,
      addressColumnOriginalNames: ['Street "A"', "City Name"],
    });

    expect(rowCount).toBe(4);
    expect(distinctRows).toEqual([
      {
        address_key: "calle peña 45, bogotá",
        address_text: "CALLE PEÑA 45, BOGOTÁ",
        part_0: "CALLE PEÑA 45",
        part_1: "BOGOTÁ",
        row_count: 2n,
      },
      {
        address_key: "münchen str., 東京",
        address_text: "München Str., 東京",
        part_0: "München Str.",
        part_1: "東京",
        row_count: 1n,
      },
      {
        address_key: `the "grand" plaza, o'brien's lane`,
        address_text: `The "Grand" Plaza, O'Brien's Lane`,
        part_0: 'The "Grand" Plaza',
        part_1: "O'Brien's Lane",
        row_count: 1n,
      },
    ]);
  });

  it("never truncates or merges unequal keys sharing their first 2,000 UTF-8 bytes", async () => {
    const asciiPrefix = "a".repeat(2_000);
    const multibytePrefix = "é".repeat(1_000);
    expect(Buffer.byteLength(asciiPrefix, "utf8")).toBe(2_000);
    expect(Buffer.byteLength(multibytePrefix, "utf8")).toBe(2_000);

    const asciiKeyOne = `${asciiPrefix}1`;
    const asciiKeyTwo = `${asciiPrefix}2`;
    const multibyteKeyOne = `${multibytePrefix}a`;
    const multibyteKeyTwo = `${multibytePrefix}b`;

    const { distinctRows, rowCount } = await _collectFromParquet({
      storedSql: `SELECT * FROM (VALUES
        (1, ${quoteSqlLiteral(asciiKeyOne)}),
        (2, ${quoteSqlLiteral(asciiKeyTwo)}),
        (3, ${quoteSqlLiteral(multibyteKeyOne)}),
        (4, ${quoteSqlLiteral(multibyteKeyTwo)})
      ) AS t(row_id, street)`,
      addressColumnOriginalNames: ["street"],
    });

    expect(rowCount).toBe(4);
    expect(distinctRows).toHaveLength(4);
    const keys = distinctRows.map((row) => {
      return String(row.address_key);
    });
    expect(keys).toEqual([
      asciiKeyOne,
      asciiKeyTwo,
      multibyteKeyOne,
      multibyteKeyTwo,
    ]);
    distinctRows.forEach((row) => {
      expect(Number(row.row_count)).toBe(1);
      expect(Buffer.byteLength(String(row.address_key), "utf8")).toBe(2_001);
    });
  });

  it("embeds LocationJoinSql.buildRowAddressKeySql verbatim and rejects invalid column counts", () => {
    const columns = ['Street "A"', "city"];
    const distinctSql = AddressChainSql.buildDistinctAddresses({
      relationSql: "read_parquet('dataset.parquet')",
      addressColumnOriginalNames: columns,
    });
    expect(distinctSql).toContain(
      LocationJoinSql.buildRowAddressKeySql(columns),
    );
    expect(() => {
      return AddressChainSql.buildDistinctAddresses({
        relationSql: "read_parquet('dataset.parquet')",
        addressColumnOriginalNames: [],
      });
    }).toThrow("Expected 1 to 6 address columns, got 0");
    expect(() => {
      return AddressChainSql.buildDistinctAddresses({
        relationSql: "read_parquet('dataset.parquet')",
        addressColumnOriginalNames: ["c1", "c2", "c3", "c4", "c5", "c6", "c7"],
      });
    }).toThrow("Expected 1 to 6 address columns, got 7");
  });
});
