import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { bindChartColumns } from "../bindChartColumns/bindChartColumns";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";

/** Initial settings for an empty chart slot, before its author chooses data. */
export const emptyChartSettings: ChartGadgetSettings = {
  query: { sql: "" },
  columns: {
    keyedBy: "columnId",
    vizConfig: AvaVizConfigs.makeEmptyConfig("bar"),
    registry: { version: 1, scopeKey: "", sqlKey: "", columns: [] },
  },
};

function grouping(
  question: DataQuestion.T,
): "rows" | "total" | "date" | "text" {
  if (question.show.type === "every_row") {
    return "rows";
  }
  if (!question.by) {
    return "total";
  }
  return question.by.every ? "date" : "text";
}

const defaultDrawing = {
  rows: "table",
  total: "table",
  date: "line",
  text: "bar",
} as const;

/**
 * Keeps the displayed group limit in sync with changes to the question or
 * drawing in chart setup and settings.
 */
export function withChartGroupLimit(
  settings: ChartGadgetSettings,
): ChartGadgetSettings {
  const { topGroups: _oldLimit, ...rest } = settings;
  const form = settings.query.form;
  if (
    !form ||
    grouping(form) !== "text" ||
    (form.order !== "largest" && form.order !== "smallest")
  ) {
    return rest;
  }
  const type = settings.columns.vizConfig.vizType;
  if (type === "bar") {
    return { ...rest, topGroups: 12 };
  }
  if (type === "pie" || type === "radar" || type === "funnel") {
    return { ...rest, topGroups: 8 };
  }
  return rest;
}

const RESULT_ROLES = ["group", "split", "value"] as const;

function _getNewResultColumns({
  before,
  after,
  registryColumns,
}: {
  before: ReturnType<typeof DataQuestion.getResultColumnNames>;
  after: ReturnType<typeof DataQuestion.getResultColumnNames>;
  registryColumns: Extract<
    ChartGadgetSettings["columns"],
    { keyedBy: "columnId" }
  >["registry"]["columns"];
}): QueryResult.Column[] {
  const resultColumns: QueryResult.Column[] = [];
  RESULT_ROLES.forEach((role) => {
    const name = after[role];
    if (name !== undefined) {
      const prior = registryColumns.find((column) => {
        return column.name === before[role];
      });
      resultColumns.push({
        name,
        dataType: prior?.dataType ?? (role === "value" ? "double" : "varchar"),
      });
    }
  });
  return resultColumns;
}

function _getRoleMappings({
  before,
  after,
  registryColumns,
  newColumns,
}: {
  before: ReturnType<typeof DataQuestion.getResultColumnNames>;
  after: ReturnType<typeof DataQuestion.getResultColumnNames>;
  registryColumns: Extract<
    ChartGadgetSettings["columns"],
    { keyedBy: "columnId" }
  >["registry"]["columns"];
  newColumns: ReturnType<typeof bindChartColumns>["columns"];
}): Map<QueryColumn.Id, QueryColumn.Id> {
  const mappings = new Map<QueryColumn.Id, QueryColumn.Id>();
  RESULT_ROLES.forEach((role) => {
    const prior = registryColumns.find((column) => {
      return column.name === before[role];
    });
    const nextOverrides = newColumns.find((column) => {
      return column.name === after[role];
    });
    if (prior && nextOverrides) {
      mappings.set(prior.id, nextOverrides.id);
    }
  });
  return mappings;
}

type QuestionColumnBindingOptions = {
  settings: ChartGadgetSettings;
  sql: string;
  scopeKey: string;
  resultColumns: QueryResult.Column[];
};

function _bindQuestionColumns(
  options: QuestionColumnBindingOptions,
): ReturnType<typeof bindChartColumns> {
  const { settings, sql, scopeKey, resultColumns } = options;
  return bindChartColumns({
    blockId: scopeKey,
    settings: { ...settings, query: { sql } },
    columns: resultColumns,
  });
}

/**
 * Carries the author's settings from each result role to its new output
 * column.
 */
function rebindQuestionColumns(
  options: Pick<QuestionColumnBindingOptions, "settings" | "sql"> & {
    previous: DataQuestion.T;
    question: DataQuestion.T;
  },
): ChartGadgetSettings["columns"] {
  const { settings, previous, question, sql } = options;
  const { columns } = settings;
  if (
    columns.keyedBy !== "columnId" ||
    !columns.registry.columns.length ||
    sql === settings.query.sql
  ) {
    return columns;
  }
  const before = DataQuestion.getResultColumnNames(previous);
  const after = DataQuestion.getResultColumnNames(question);
  const resultColumns = _getNewResultColumns({
    before,
    after,
    registryColumns: columns.registry.columns,
  });
  if (!resultColumns.length) {
    return columns;
  }
  const bound = _bindQuestionColumns({
    settings,
    sql,
    scopeKey: columns.registry.scopeKey,
    resultColumns,
  });
  return {
    keyedBy: "columnId",
    vizConfig: AvaVizConfigs.remapColumnIds({
      config: columns.vizConfig,
      mappings: _getRoleMappings({
        before,
        after,
        registryColumns: columns.registry.columns,
        newColumns: bound.columns,
      }),
    }),
    registry: { ...bound.registry, columns: [...bound.registry.columns] },
  };
}

function _getColumnsForNewGrouping({
  settings,
  previous,
  shape,
}: {
  settings: ChartGadgetSettings;
  previous: DataQuestion.T | undefined;
  shape: ReturnType<typeof grouping>;
}): ChartGadgetSettings["columns"] {
  const { columns } = settings;
  const current = columns.vizConfig.vizType;
  let type: AvaVizConfig.BuiltInType = defaultDrawing[shape];
  const explicitlyChosen =
    columns.keyedBy === "columnId" && columns.vizConfig.vizTypeChosenByAuthor;
  const keptChoice =
    explicitlyChosen ||
    (settings.query.sql &&
      (!previous || current !== defaultDrawing[grouping(previous)]));
  if (
    keptChoice &&
    shape !== "rows" &&
    shape !== "total" &&
    (current === "table" ||
      current === "bar" ||
      current === "line" ||
      current === "area" ||
      (explicitlyChosen && current === "pie") ||
      (shape === "text" &&
        (current === "pie" || current === "radar" || current === "funnel")))
  ) {
    type = current;
  }
  const vizConfig = AvaVizConfigs.makeEmptyConfig(type);
  return {
    keyedBy: "columnId",
    vizConfig:
      explicitlyChosen && type === current
        ? { ...vizConfig, vizTypeChosenByAuthor: true }
        : vizConfig,
    registry:
      columns.keyedBy === "columnId"
        ? columns.registry
        : { version: 1, scopeKey: "", sqlKey: "", columns: [] },
  };
}

/**
 * Builds a chart for a plain-words question while preserving compatible
 * drawing choices.
 */
export function applyDataQuestion({
  settings,
  question,
}: Readonly<{
  settings: ChartGadgetSettings;
  question: DataQuestion.T;
}>): ChartGadgetSettings {
  const sql = DataQuestion.toSql(question);
  const previous = settings.query.form;
  const shape = grouping(question);
  let columns = settings.columns;
  columns =
    !previous || grouping(previous) !== shape
      ? _getColumnsForNewGrouping({ settings, previous, shape })
      : rebindQuestionColumns({ settings, previous, question, sql });
  return withChartGroupLimit({
    ...settings,
    columns,
    query: { sql, form: question },
  });
}
