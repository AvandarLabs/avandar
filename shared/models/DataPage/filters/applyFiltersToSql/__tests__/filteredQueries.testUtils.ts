/** Queries over two datasets that filtering has to handle. */

export const DATASET_A = "11111111-1111-4111-8111-111111111111";
export const DATASET_B = "22222222-2222-4222-8222-222222222222";

const A = `"${DATASET_A}"`;
const B = `"${DATASET_B}"`;

/**
 * Queries filtered on their source rows, and some that only their result can
 * be filtered for.
 */
export const FILTERED_QUERIES = {
  grouping: `SELECT "month", sum("cases") AS c FROM ${A} GROUP BY 1 ORDER BY 1`,
  join: `SELECT a."month", sum(b."beds") AS n FROM ${A} a LEFT JOIN ${B} b USING ("county") GROUP BY 1 ORDER BY 1`,
  subquery: `SELECT count(*) AS n FROM (SELECT "month", sum("cases") AS c FROM ${A} GROUP BY 1) t WHERE c > 10`,
  with: `WITH m AS (SELECT "month", "cases" FROM ${A}) SELECT "month", max("cases") AS c FROM m GROUP BY 1 ORDER BY 1`,
  shareOfTotal: `SELECT "month", sum("cases") * 1.0 / (SELECT sum("cases") FROM ${A}) AS s FROM ${A} GROUP BY 1 ORDER BY 1`,
  withRecursive: `WITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM t WHERE n < 3) SELECT t.n, count(*) AS c FROM t CROSS JOIN ${A} GROUP BY 1 ORDER BY 1`,
  unionAll: `SELECT "county" FROM ${A} UNION ALL SELECT "county" FROM ${A} ORDER BY 1`,
  correlatedExists: `SELECT count(*) AS n FROM ${B} b WHERE EXISTS (SELECT 1 FROM ${A} a WHERE a."county" = b."county")`,
  trailingSemicolon: `SELECT count(*) AS n FROM ${A};`,
  trailingComment: `SELECT count(*) AS n FROM ${A} -- all of them`,
  leadingComment: `-- cases by month\n/* all of them */ WITH m AS (SELECT * FROM ${A}) SELECT count(*) AS n FROM m`,
  commentsAroundInnerWith: `/* a */ SELECT count(*) AS n, (SELECT count(*) FROM ${A}) AS total FROM (/* b */ WITH m AS (SELECT * FROM ${A}) SELECT * FROM m) t`,
  commentBeforeRecursive: `WITH /* c */ RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM t WHERE n < 3) SELECT t.n, count(*) AS c FROM t CROSS JOIN ${A} GROUP BY 1 ORDER BY 1`,
  quotedNameAfterWith: `WITH"m" AS (SELECT * FROM ${A}) SELECT count(*) AS n FROM "m"`,
  commentAfterWith: `WITH/* c */m AS (SELECT * FROM ${A}) SELECT count(*) AS n FROM m`,
  parenthesisedWith: `(/* c */ (WITH m AS (SELECT "county" FROM ${A}) SELECT "county", count(*) AS n FROM m GROUP BY 1))`,
  ownCopyOfDataset: `WITH ${A} AS (SELECT * FROM ${A} WHERE "month" > 0) SELECT "county", count(*) AS n FROM ${A} GROUP BY 1`,
  unreadable: `SELECT "county", count(*) AS n FROM ${A} GROUP BY ALL`,
  twoStatements: `SELECT 1; SELECT "county", count(*) AS n FROM ${A} GROUP BY ALL`,
} as const;
