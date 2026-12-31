import { describe, expect, it } from "vitest";
import { doesSqlShowShares } from "$/models/DataPage/filters/doesSqlShowShares/doesSqlShowShares.ts";

const A = "00000000-0000-4000-8000-000000000001";

describe("doesSqlShowShares", () => {
  it.each([
    [
      `SELECT "m", sum("c") * 1.0 / (SELECT sum("c") FROM "${A}") AS s FROM "${A}" GROUP BY 1`,
      true,
    ],
    [
      `SELECT "m", sum("c") / sum(sum("c")) OVER () AS s FROM "${A}" GROUP BY 1`,
      true,
    ],
    [`SELECT "m", sum("c") AS s FROM "${A}" GROUP BY 1`, false],
    [
      `SELECT "m", sum("c") * 100.0 / nullif(sum(sum("c")) OVER (), 0) AS s FROM "${A}" GROUP BY ALL`,
      true,
    ],
    [`SELECT sum("c") / count(*) AS "average" FROM "${A}"`, false],
    [
      `SELECT sum("c") / 2 AS half, sum(sum("c")) OVER () FROM "${A}" GROUP BY "m"`,
      false,
    ],
    [`SELECT "a / (select 1)" FROM "${A}" -- / (select 2)`, false],
    [
      `SELECT "m", (sum("c") - lag(sum("c")) OVER (ORDER BY "m")) / lag(sum("c")) OVER (ORDER BY "m") FROM "${A}" GROUP BY 1`,
      false,
    ],
    [
      `SELECT "m", sum("c") / nullif(lead(sum("c")) OVER (ORDER BY "m"), 0) FROM "${A}" GROUP BY 1`,
      false,
    ],
    [`SELECT sum("a") / sum("a" / "b") OVER () FROM "${A}"`, true],
    [
      `SELECT "m", sum("c") / sum(sum("c")) FILTER (WHERE "x" > 0) OVER () FROM "${A}" GROUP BY 1`,
      true,
    ],
  ])("knows whether %s shows shares", (sql, expected) => {
    expect(doesSqlShowShares(sql)).toBe(expected);
  });
});
