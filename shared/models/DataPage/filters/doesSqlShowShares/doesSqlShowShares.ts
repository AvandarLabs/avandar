import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql.ts";

/** A name or a function's name, as the masked code of SQL writes it. */
const OPERAND_NAME = /^\s*[\w.#]*\s*/;

/** What may follow a call: which rows it takes, and its window. */
const CALL_SUFFIX = /^\s*(?:filter\b\s*|over\b\s*[\w#]*\s*)/i;
const FILTER_CLAUSE = /^\s*filter\b\s*/i;
const OVER_KEYWORD = /^\s*over\b/i;
const SUBQUERY = /\bselect\b/i;
const AGGREGATE_CALL = /\b(?:sum|count|avg|min|max)\s*(?=\()/gi;

/** How long the parenthesised group at the start of `code` is, if it has one. */
function _getGroupLength(code: string): number {
  if (!code.startsWith("(")) {
    return 0;
  }
  let depth = 0;
  const end = Array.from(code).findIndex((character) => {
    depth += character === "(" ? 1 : character === ")" ? -1 : 0;
    return depth === 0;
  });
  return end === -1 ? code.length : end + 1;
}

/** The expression that a division divides by, at the start of `code`. */
function _getDivisor(code: string): string {
  let length = OPERAND_NAME.exec(code)![0].length;
  length += _getGroupLength(code.slice(length));
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     A call has any number of clauses, each found where the last one ends */
  while (CALL_SUFFIX.test(code.slice(length))) {
    length += CALL_SUFFIX.exec(code.slice(length))![0].length;
    length += _getGroupLength(code.slice(length));
  }
  return code.slice(0, length);
}

/**
 * Whether `code` has an aggregate over a window, which totals rows. Other
 * window functions, such as `lag`, read one row and so give no total.
 */
function _hasWindowTotal(code: string): boolean {
  return Array.from(code.matchAll(AGGREGATE_CALL)).some((call) => {
    let rest = code.slice(call.index + call[0].length);
    rest = rest.slice(_getGroupLength(rest));
    const filter = FILTER_CLAUSE.exec(rest)?.[0];
    if (filter) {
      rest = rest.slice(filter.length);
      rest = rest.slice(_getGroupLength(rest));
    }
    return OVER_KEYWORD.test(rest);
  });
}

/**
 * Whether a query's values are shares of a total, for example one county's part
 * of all cases. That is, it divides by a subquery or by a total over a window
 * of the rows, so filtering the rows changes what each share is part of.
 */
export function doesSqlShowShares(sql: string): boolean {
  const code = GadgetSql.maskSql(sql);
  return Array.from(code.matchAll(/\//g)).some((slash) => {
    const divisor = _getDivisor(code.slice(slash.index + 1));
    return SUBQUERY.test(divisor) || _hasWindowTotal(divisor);
  });
}
