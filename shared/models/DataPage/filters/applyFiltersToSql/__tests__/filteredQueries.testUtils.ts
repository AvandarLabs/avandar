/** Queries over two datasets that filtering has to handle. */

/** The primary dataset used by the filter SQL fixtures. */
export const DATASET_A = "11111111-1111-4111-8111-111111111111";
/** The second dataset used by join and correlation fixtures. */
export const DATASET_B = "22222222-2222-4222-8222-222222222222";

const A = `"${DATASET_A}"`;
const B = `"${DATASET_B}"`;

/**
 * Queries filtered on their source rows, and some that only their result can
 * be filtered for.
 */
export const FILTERED_QUERIES = {
  /** Groups rows by month. */
  grouping: `SELECT "month", sum("cases") AS c FROM ${A} GROUP BY 1 ORDER BY 1`,
  /** Groups rows after a left join by county. */
  join: `SELECT a."month", sum(b."beds") AS n FROM ${A} a LEFT JOIN ${B} b USING ("county") GROUP BY 1 ORDER BY 1`,
  /** Filters grouped rows in a derived table. */
  subquery: `SELECT count(*) AS n FROM (SELECT "month", sum("cases") AS c FROM ${A} GROUP BY 1) t WHERE c > 10`,
  /** Reads from a common table expression. */
  with: `WITH m AS (SELECT "month", "cases" FROM ${A}) SELECT "month", max("cases") AS c FROM m GROUP BY 1 ORDER BY 1`,
  /** Computes each month’s share of the total. */
  shareOfTotal: `SELECT "month", sum("cases") * 1.0 / (SELECT sum("cases") FROM ${A}) AS s FROM ${A} GROUP BY 1 ORDER BY 1`,
  /** Reads a recursive common table expression. */
  withRecursive: `WITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM t WHERE n < 3) SELECT t.n, count(*) AS c FROM t CROSS JOIN ${A} GROUP BY 1 ORDER BY 1`,
  /** Combines two result sets with UNION ALL. */
  unionAll: `SELECT "county" FROM ${A} UNION ALL SELECT "county" FROM ${A} ORDER BY 1`,
  /** Uses a correlated EXISTS condition. */
  correlatedExists: `SELECT count(*) AS n FROM ${B} b WHERE EXISTS (SELECT 1 FROM ${A} a WHERE a."county" = b."county")`,
  /** Ends in a semicolon. */
  trailingSemicolon: `SELECT count(*) AS n FROM ${A};`,
  /** Ends in a line comment. */
  trailingComment: `SELECT count(*) AS n FROM ${A} -- all of them`,
  /** Starts with comments before WITH. */
  leadingComment: `-- cases by month\n/* all of them */ WITH m AS (SELECT * FROM ${A}) SELECT count(*) AS n FROM m`,
  /** Places comments around a nested WITH. */
  commentsAroundInnerWith: `/* a */ SELECT count(*) AS n, (SELECT count(*) FROM ${A}) AS total FROM (/* b */ WITH m AS (SELECT * FROM ${A}) SELECT * FROM m) t`,
  /** Places a comment between WITH and RECURSIVE. */
  commentBeforeRecursive: `WITH /* c */ RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM t WHERE n < 3) SELECT t.n, count(*) AS c FROM t CROSS JOIN ${A} GROUP BY 1 ORDER BY 1`,
  /** Quotes the CTE name immediately after WITH. */
  quotedNameAfterWith: `WITH"m" AS (SELECT * FROM ${A}) SELECT count(*) AS n FROM "m"`,
  /** Places a block comment between WITH and the CTE name. */
  commentAfterWith: `WITH/* c */m AS (SELECT * FROM ${A}) SELECT count(*) AS n FROM m`,
  /** Wraps the WITH query in parentheses. */
  parenthesisedWith: `(/* c */ (WITH m AS (SELECT "county" FROM ${A}) SELECT "county", count(*) AS n FROM m GROUP BY 1))`,
  /** Uses a CTE named after a dataset. */
  ownCopyOfDataset: `WITH ${A} AS (SELECT * FROM ${A} WHERE "month" > 0) SELECT "county", count(*) AS n FROM ${A} GROUP BY 1`,
  /** Uses GROUP BY ALL. */
  unreadable: `SELECT "county", count(*) AS n FROM ${A} GROUP BY ALL`,
  /** Contains two SQL statements. */
  twoStatements: `SELECT 1; SELECT "county", count(*) AS n FROM ${A} GROUP BY ALL`,
} as const;
