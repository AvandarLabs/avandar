import { quoteSqlLiteral } from "@avandar/utils/sql";
import { describe, expect, it } from "vitest";
import { buildTrimmedTextSql } from "@/lib/sql/buildTrimmedTextSql/buildTrimmedTextSql";
import { withDuckDb } from "../../../../tests/integration/queries/executedDuckDb";

/** One past the largest Unicode code point. */
const UNICODE_CODE_POINT_LIMIT = 0x110000;

/**
 * DuckDB cannot store the UTF-16 surrogate code points, so they are skipped.
 */
const SURROGATE_RANGE_START = 0xd800;
const SURROGATE_RANGE_END = 0xdfff;

/**
 * Every code point that `String.prototype.trim` removes from a lone character.
 */
function _listJsTrimmedCodePoints(): number[] {
  const codePoints: number[] = [];
  for (
    let codePoint = 0;
    codePoint < UNICODE_CODE_POINT_LIMIT;
    codePoint += 1
  ) {
    const isSurrogate =
      codePoint >= SURROGATE_RANGE_START && codePoint <= SURROGATE_RANGE_END;
    if (!isSurrogate && String.fromCodePoint(codePoint).trim() === "") {
      codePoints.push(codePoint);
    }
  }
  return codePoints;
}

describe("buildTrimmedTextSql", () => {
  it("trims exactly the code points that String.prototype.trim removes, across all of Unicode", async () => {
    const trimmedByDuckDb = await withDuckDb(async (connection) => {
      const result = await connection.runAndReadAll(`
        SELECT cp FROM range(0, ${UNICODE_CODE_POINT_LIMIT}) AS t(cp)
        WHERE cp NOT BETWEEN ${SURROGATE_RANGE_START} AND ${SURROGATE_RANGE_END}
          AND ${buildTrimmedTextSql("chr(cp::INTEGER)")} = ''
        ORDER BY cp
      `);
      return result.getRowObjects().map((row) => {
        return Number(row.cp);
      });
    });

    expect(trimmedByDuckDb).toEqual(_listJsTrimmedCodePoints());
  });

  it("trims leading and trailing padding and keeps interior characters, as String.prototype.trim does", async () => {
    const samples = [
      "\u00A0Clinic\u3000",
      "\uFEFF\u2028Clinic\u2029",
      "\u0085Clinic\u0085",
      "\t\n Clinic \r\n",
      "Cli\u00A0nic",
      " \u00A0 ",
      "\u180EClinic",
    ];
    const trimmedSamples = await withDuckDb(async (connection) => {
      const valueRows = samples
        .map((sample, position) => {
          return `(${position}, ${quoteSqlLiteral(sample)})`;
        })
        .join(", ");
      const result = await connection.runAndReadAll(`
        SELECT ${buildTrimmedTextSql("value")} AS trimmed
        FROM (VALUES ${valueRows}) AS t(position, value)
        ORDER BY position
      `);
      return result.getRowObjects().map((row) => {
        return String(row.trimmed);
      });
    });

    expect(trimmedSamples).toEqual(
      samples.map((sample) => {
        return sample.trim();
      }),
    );
  });
});
