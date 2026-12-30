import { bindChartColumns } from "../bindChartColumns/bindChartColumns";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";

/** Initial settings for an empty chart slot, before its author chooses data. */
export const emptyChartSettings: ChartGadgetSettings = {
  query: { sql: "" },
  columns: { keyedBy: "columnId", vizConfig: AvaVizConfigs.makeEmptyConfig("bar"), registry: { version: 1, scopeKey: "", sqlKey: "", columns: [] } },
};

function grouping(question: DataQuestion.T): "rows" | "total" | "date" | "text" {
  if (question.show.type === "every_row") return "rows";
  if (!question.by) return "total";
  return question.by.every ? "date" : "text";
}

const defaultDrawing = { rows: "table", total: "table", date: "line", text: "bar" } as const;

/** Removes obsolete display limits and applies the limit appropriate to a size-ranked group. */
export function withChartGroupLimit(settings: ChartGadgetSettings): ChartGadgetSettings {
  const { topGroups: _oldLimit, ...rest } = settings;
  const form = settings.query.form;
  if (!form || grouping(form) !== "text" || (form.order !== "largest" && form.order !== "smallest")) return rest;
  const type = settings.columns.vizConfig.vizType;
  if (type === "bar") return { ...rest, topGroups: 12 };
  if (type === "pie" || type === "radar" || type === "funnel") return { ...rest, topGroups: 8 };
  return rest;
}

/** Carries the author's settings from each result role to its new output column. */
function rebindQuestionColumns(
  settings: ChartGadgetSettings,
  previous: DataQuestion.T,
  question: DataQuestion.T,
  sql: string,
): ChartGadgetSettings["columns"] {
  const { columns } = settings;
  if (columns.keyedBy !== "columnId" || !columns.registry.columns.length || sql === settings.query.sql) return columns;
  const before = DataQuestion.getResultColumnNames(previous);
  const after = DataQuestion.getResultColumnNames(question);
  const roles = ["group", "split", "value"] as const;
  const resultColumns: QueryResult.Column[] = [];
  for (const role of roles) {
    const name = after[role];
    if (name !== undefined) {
      const prior = columns.registry.columns.find(column => column.name === before[role]);
      resultColumns.push({ name, dataType: prior?.dataType ?? (role === "value" ? "double" : "varchar") });
    }
  }
  if (!resultColumns.length) return columns;
  const bound = bindChartColumns({ blockId: columns.registry.scopeKey, settings: { ...settings, query: { sql } }, columns: resultColumns });
  const mappings = new Map<QueryColumn.Id, QueryColumn.Id>();
  for (const role of roles) {
    const prior = columns.registry.columns.find(column => column.name === before[role]);
    const next = bound.columns.find(column => column.name === after[role]);
    if (prior && next) mappings.set(prior.id, next.id);
  }
  return {
    keyedBy: "columnId",
    vizConfig: AvaVizConfigs.remapColumnIds({ config: columns.vizConfig, mappings }),
    registry: { ...bound.registry, columns: [...bound.registry.columns] },
  };
}

/** Builds a chart for a plain-words question while preserving compatible drawing choices. */
export function applyDataQuestion({ settings, question }: Readonly<{
  settings: ChartGadgetSettings;
  question: DataQuestion.T;
}>): ChartGadgetSettings {
  const sql = DataQuestion.toSql(question);
  const previous = settings.query.form;
  const shape = grouping(question);
  let columns = settings.columns;
  if (!previous || grouping(previous) !== shape) {
    const current = columns.vizConfig.vizType;
    let type: AvaVizConfig.BuiltInType = defaultDrawing[shape];
    const explicitlyChosen = columns.keyedBy === "columnId" && columns.vizConfig.vizTypeChosenByAuthor;
    const keptChoice = explicitlyChosen || (settings.query.sql && (!previous || current !== defaultDrawing[grouping(previous)]));
    if (keptChoice && shape !== "rows" && shape !== "total" &&
      (current === "table" || current === "bar" || current === "line" || current === "area" ||
       (explicitlyChosen && current === "pie") ||
       (shape === "text" && (current === "pie" || current === "radar" || current === "funnel")))) {
      type = current;
    }
    const vizConfig = AvaVizConfigs.makeEmptyConfig(type);
    columns = { keyedBy: "columnId", vizConfig: explicitlyChosen && type === current ? { ...vizConfig, vizTypeChosenByAuthor: true } : vizConfig,
      registry: columns.keyedBy === "columnId" ? columns.registry : { version: 1, scopeKey: "", sqlKey: "", columns: [] } };
  } else {
    columns = rebindQuestionColumns(settings, previous, question, sql);
  }
  return withChartGroupLimit({ ...settings, columns, query: { sql, form: question } });
}
