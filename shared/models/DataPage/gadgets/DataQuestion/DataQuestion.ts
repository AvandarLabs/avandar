/* oxlint-disable typescript/no-namespace */
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { z } from "zod";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";
import type { DataQuestionT } from "./DataQuestion.types.ts";

const Schema = z.strictObject({
  datasetId: z.string(),
  show: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("rows") }),
    z.strictObject({ type: z.literal("every_row") }),
    z.strictObject({ type: z.enum(["sum", "avg", "min", "max"]), columnName: z.string() }),
  ]),
  by: z.strictObject({ columnName: z.string(), every: z.enum(["day", "week", "month", "quarter", "year"]).optional() }).optional(),
  splitBy: z.string().optional(),
  order: z.enum(["largest", "smallest", "name"]).optional(),
});

/** Plain-words questions and their DuckDB queries, for example gadget editors. */
export const DataQuestion = {
  Schema,

  toSql(question: DataQuestionT): string {
    const table = quoteSqlIdentifier(question.datasetId);
    if (question.show.type === "every_row") {
      return `SELECT * FROM ${table}`;
    }
    const { by, splitBy, show } = question;
    const group = by ? quoteSqlIdentifier(by.columnName) : undefined;
    const groupExpression = group && by?.every
      ? `CAST(date_trunc('${by.every}', ${group}) AS DATE)`
      : group;
    const split = splitBy ? quoteSqlIdentifier(splitBy) : undefined;
    const value = show.type === "rows" ? "count(*)" : `${show.type}(${quoteSqlIdentifier(show.columnName)})`;
    const names = DataQuestion.getResultColumnNames(question);
    const selections = [
      ...(group && groupExpression ? [`${groupExpression} AS ${quoteSqlIdentifier(names.group!)}`] : []),
      ...(split ? [`${split} AS ${quoteSqlIdentifier(names.split!)}`] : []),
      `${value} AS ${quoteSqlIdentifier(names.value!)}`,
    ];
    const groupCount = Number(Boolean(group)) + Number(Boolean(split));
    const positions = Array.from({ length: groupCount }, (_, index) => index + 1);
    const where = group && by?.every ? ` WHERE ${group} IS NOT NULL` : "";
    const groupBy = groupCount ? ` GROUP BY ${positions.join(", ")}` : "";
    let orderBy = "";
    if (groupCount) {
      if (by?.every || !question.order || question.order === "name") {
        orderBy = ` ORDER BY ${positions.join(", ")}`;
      } else {
        const direction = question.order === "largest" ? "DESC" : "ASC";
        const sortValue = group && split ? `sum(${value}) OVER (PARTITION BY ${groupExpression})` : String(groupCount + 1);
        orderBy = ` ORDER BY ${sortValue} ${direction} NULLS LAST, ${positions.join(", ")}`;
      }
    }
    return `SELECT ${selections.join(", ")} FROM ${table}${where}${groupBy}${orderBy}`;
  },

  suggest({ datasetId, columns }: Readonly<{ datasetId: string; columns: ReadonlyArray<{ name: string; dataType: AvaDataType.T }> }>): DataQuestionT[] {
    const numeric = columns.find((column) => AvaDataType.isNumeric(column.dataType) && !/(?:id|code|fips|zip|year|lat|lng|latitude|longitude)$/i.test(column.name));
    const date = columns.find((column) => column.dataType === "date" || column.dataType === "timestamp");
    const category = columns.find((column) => AvaDataType.isText(column.dataType));
    const show: DataQuestionT["show"] = numeric ? { type: "sum", columnName: numeric.name } : { type: "rows" };
    return [
      ...(numeric && !date && !category ? [{ datasetId, show }] : []),
      ...(numeric && date ? [{ datasetId, show, by: { columnName: date.name, every: "month" as const } }] : []),
      ...(category ? [{ datasetId, show, by: { columnName: category.name }, order: "largest" as const }] : []),
      { datasetId, show: { type: "every_row" as const } },
    ];
  },

  getResultColumnNames(question: DataQuestionT): { group?: string; split?: string; value?: string } {
    if (question.show.type === "every_row") {
      return {};
    }
    const value = question.show.type === "rows" ? "rows" : question.show.columnName;
    const used = new Set([value.toLowerCase()]);
    const reserved = new Set([value, question.by?.columnName, question.splitBy].filter((name): name is string => name !== undefined).map((name) => name.toLowerCase()));
    const choose = (name: string, suffix: string): string => {
      if (!used.has(name.toLowerCase())) {
        used.add(name.toLowerCase());
        return name;
      }
      let candidate = `${name}_${suffix}`;
      let index = 2;
      while (reserved.has(candidate.toLowerCase()) || used.has(candidate.toLowerCase())) {
        candidate = `${name}_${suffix}_${index}`;
        index += 1;
      }
      used.add(candidate.toLowerCase());
      return candidate;
    };
    return {
      ...(question.by ? { group: choose(question.by.columnName, "group") } : {}),
      ...(question.splitBy ? { split: choose(question.splitBy, "split") } : {}),
      value,
    };
  },
};

/** A saved plain-words question for constructing a data gadget query. */
export namespace DataQuestion {
  export type T = DataQuestionT;
}
