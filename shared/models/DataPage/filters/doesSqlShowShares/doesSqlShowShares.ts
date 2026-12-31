import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql.ts";

/** A name or a function's name, as the masked code of SQL writes it. */
const OPERAND_NAME = /^\s*[\w.#]*\s*/;
const OVER_CLAUSE = /^\s*over\b\s*[\w#]*\s*/i;
const TOTAL_OF_ROWS = /\b(?:select|over)\b/i;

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

/** The expression that a division divides by. */
function _getDivisor(code: string): string {
  let length = OPERAND_NAME.exec(code)![0].length;
  length += _getGroupLength(code.slice(length));
  const over = OVER_CLAUSE.exec(code.slice(length))?.[0].length;
  if (over) {
    length += over;
    length += _getGroupLength(code.slice(length));
  }
  return code.slice(0, length);
}

/**
 * Whether a query's values are shares of a total, for example one county's part
 * of all cases. That is, it divides by a subquery or by a window over the rows,
 * so filtering the rows changes what each share is part of.
 */
export function doesSqlShowShares(sql: string): boolean {
  return GadgetSql.maskSql(sql)
    .split("/")
    .slice(1)
    .some((afterSlash) => {
      return TOTAL_OF_ROWS.test(_getDivisor(afterSlash));
    });
}
