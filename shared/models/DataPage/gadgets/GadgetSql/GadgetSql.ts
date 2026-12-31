import { isPlainObject, traverse } from "@avandar/utils";
import { Parser } from "node-sql-parser";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads.ts";
import {
  getReadColumns,
  hasColumn,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasetsHelpers.ts";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef.ts";
import type { ReadonlySourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";

const PARSER = new Parser();
const SQL_TOKENS =
  /(\$(?:[a-zA-Z_][a-zA-Z_0-9]*)?\$)[\s\S]*?\1|(?<![a-zA-Z_0-9$])[eE]'(?:\\[\s\S]|''|[^'\\])*'|'(?:''|[^'])*'|--[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:[^"]|"")*"/g;
const LEADING_WITH = /^\s*with\b(?:\s+recursive\b)?/i;
const PARENTHESISED_WITH = /^\s*\([\s(]*with\b/i;

/**
 * The code of `sql`, at the same length, so that an index in one is an index in
 * the other. Comments are blank, and texts and names are filled with `#`.
 */
function _maskSql(sql: string): string {
  return sql.replace(SQL_TOKENS, (token) => {
    const isComment = token.startsWith("--") || token.startsWith("/*");
    return (isComment ? " " : "#").repeat(token.length);
  });
}

/**
 * The index just past the last character of `code` that is not a blank or a
 * `;`. Scans from the end, since a `$`-anchored pattern takes quadratic time on
 * a long run of blanks inside the code.
 */
function _findCodeEnd(code: string): number {
  let end = code.length;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Scan back from the end, which a pattern cannot do in linear time */
  while (end > 0 && /[\s;]/.test(code[end - 1]!)) {
    end -= 1;
  }
  return end;
}

/** The names of the shared table expressions a statement starts with. */
function _getWithNames(statement: unknown): string[] {
  if (!isPlainObject(statement) || !Array.isArray(statement["with"])) {
    return [];
  }
  return statement["with"].flatMap((entry: unknown) => {
    const name = isPlainObject(entry) ? entry["name"] : undefined;
    return isPlainObject(name) && typeof name["value"] === "string"
      ? [name["value"].toLowerCase()]
      : [];
  });
}

/**
 * Inspects chart SQL for source relations and publishing needs. This lets
 * gadget publishing select the datasets and columns a chart requires.
 */
export const GadgetSql = {
  /** Finds the sources named by a gadget query. */
  getSources(sql: string): { datasetIds: string[]; caseTypeIds: string[] } {
    const datasetIds = new Set<string>();
    const caseTypeIds = new Set<string>();
    Array.from(sql.matchAll(SQL_TOKENS)).forEach((match) => {
      const token = match[0];
      if (!token.startsWith('"')) {
        return;
      }
      const ref = RelationRef.fromTableName(
        token.slice(1, -1).replaceAll('""', '"').toLowerCase(),
      );
      if (ref?.kind === "dataset") {
        datasetIds.add(ref.id);
      } else if (ref?.kind === "concept") {
        caseTypeIds.add(ref.id);
      }
    });
    return { datasetIds: [...datasetIds], caseTypeIds: [...caseTypeIds] };
  },

  /** Finds the dataset fields needed to publish a gadget query. */
  getDatasetNeeds({
    sql,
    fields,
  }: Readonly<{ sql: string; fields: ReadonlySourceFields }>): Array<{
    datasetId: string;
    columns: string[] | "all";
  }> {
    const reads = getQueryReads(sql);
    return GadgetSql.getSources(sql).datasetIds.map((datasetId) => {
      const available = fields.datasets[datasetId];
      if (reads.kind !== "columns" || available === undefined) {
        return { datasetId, columns: "all" };
      }
      const columnNames = getReadColumns(reads);
      return {
        datasetId,
        columns: available.filter((columnName) => {
          return hasColumn({ columnNames, columnName });
        }),
      };
    });
  },

  /**
   * The code of `sql` alone, at the same length: comments are blank, and texts
   * and names are filled with `#`, so that a pattern finds only code.
   */
  maskSql(sql: string): string {
    return _maskSql(sql);
  },

  /**
   * Splits SQL before its last statement, the one whose result is shown.
   * `lastStatement` has no trailing `;` or comment, so it can be put inside
   * parentheses. `earlierStatements` is empty when there is only one.
   */
  splitLastStatement(sql: string): {
    earlierStatements: string;
    lastStatement: string;
  } {
    const code = _maskSql(sql);
    const end = _findCodeEnd(code);
    const start = code.lastIndexOf(";", end - 1) + 1;
    return {
      earlierStatements: sql.slice(0, start),
      lastStatement: sql.slice(start, end).trim(),
    };
  },

  /**
   * The index just past the `WITH` or `WITH RECURSIVE` that the SQL starts
   * with, or undefined when it starts with neither.
   */
  findLeadingWithEnd(sql: string): number | undefined {
    return LEADING_WITH.exec(_maskSql(sql))?.[0].length;
  },

  /**
   * Checks whether filters can be applied to the source rows, by putting a
   * filtered copy of a dataset in front of the query. A query cannot take one
   * when it is parenthesised around its own `WITH`, or already gives a shared
   * table expression a dataset's name.
   */
  canFilterSourceRows(sql: string): boolean {
    if (PARENTHESISED_WITH.test(_maskSql(sql))) {
      return false;
    }
    try {
      const ast = PARSER.astify(sql, { database: "PostgresQL" });
      if (Array.isArray(ast) && ast.length !== 1) {
        return false;
      }
      let qualified = false;
      traverse(ast, (node) => {
        if (isPlainObject(node) && Array.isArray(node["from"])) {
          qualified ||= node["from"].some((entry: unknown) => {
            return (
              isPlainObject(entry) &&
              typeof entry["table"] === "string" &&
              (entry["db"] != null || entry["schema"] != null)
            );
          });
        }
      });
      const { datasetIds } = GadgetSql.getSources(sql);
      const hasOwnCopy = _getWithNames([ast].flat()[0]).some((name) => {
        return datasetIds.includes(name);
      });
      return !qualified && !hasOwnCopy;
    } catch {
      return false;
    }
  },
};
