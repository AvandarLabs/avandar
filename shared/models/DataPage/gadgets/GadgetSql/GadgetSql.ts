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
  /(\$(?:[a-zA-Z_][a-zA-Z_0-9]*)?\$)[\s\S]*?\1|'(?:''|[^'])*'|--[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:[^"]|"")*"/g;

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

  /** Checks whether filters can be applied to the source rows. */
  canFilterSourceRows(sql: string): boolean {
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
      return !qualified;
    } catch {
      return false;
    }
  },
};
