/** Compares legacy and converted filters on DuckDB rows. */

import { describe, expect } from "vitest";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { isSameAsFilteringResult } from "../isSameAsFilteringResult/isSameAsFilteringResult";
import {
  itWithDuckDb as it,
  A,
  FROM,
  seed,
  compare,
} from "./sameNumbersFixtures";

const FALLBACKS = [
  {
    name: "two statements",
    sql: `SELECT 1; SELECT county, sum(cases) AS c ${FROM} GROUP BY 1`,
  },
  {
    name: "parenthesized WITH",
    sql: `(WITH k AS (SELECT county, cases ${FROM}) SELECT county, sum(cases) AS c FROM k GROUP BY 1)`,
  },
  {
    name: "schema-qualified table",
    sql: `SELECT county, sum(cases) AS c FROM main."${A}" GROUP BY 1`,
  },
];

describe("filter conversion on seeded rows", () => {
  it.for(FALLBACKS)(
    "retains the same result-filtered rows for $name",
    async ({ sql }, { connection }) => {
      await seed(connection);
      expect(GadgetSql.canFilterSourceRows(sql)).toBe(false);
      expect(isSameAsFilteringResult({ sql, columnName: "county" })).toBe(true);
      const { oldRows, newRows } = await compare({
        connection,
        sql,
        columnName: "county",
      });
      expect(oldRows).toHaveLength(1);
      expect(newRows).toEqual(oldRows);
    },
  );
});
