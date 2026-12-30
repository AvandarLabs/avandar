/** Tests how structured questions change chart type, query and group limits. */
import { expect, it } from "vitest";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { bindChartColumns } from "../bindChartColumns/bindChartColumns";
import { applyDataQuestion, emptyChartSettings } from "./chartQuestionHelpers";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";

const county: DataQuestion.T = {
  datasetId: "a",
  show: { type: "rows" },
  by: { columnName: "county" },
};

it.each([
  ["largest", "bar", 12],
  ["smallest", "pie", 8],
  ["largest", "funnel", 8],
  ["smallest", "radar", 8],
  ["name", "bar", undefined],
  ["largest", "table", undefined],
] as const)("orders %s as %s with a limit of %s", (order, type, count) => {
  const settings: ChartGadgetSettings = {
    query: { sql: "SELECT 1", question: "previous", form: county },
    columns: {
      keyedBy: "columnId",
      registry: { version: 1, scopeKey: "", sqlKey: "", columns: [] },
      vizConfig: AvaVizConfigs.makeEmptyConfig(type),
    },
    topGroups: 42,
  };
  const question = { ...county, by: { columnName: "age group" }, order };
  const nextSettings = applyDataQuestion({ settings, question });
  expect(nextSettings.topGroups).toBe(count);
  expect(nextSettings.columns.vizConfig.vizType).toBe(type);
  expect(nextSettings.query).toEqual({
    form: question,
    sql: expect.stringContaining('"age group"'),
  });
});

it("carries the author's pie label to the replacement grouping field", () => {
  const first = applyDataQuestion({
    settings: emptyChartSettings,
    question: county,
  });
  const bound = bindChartColumns({
    blockId: "b",
    settings: first,
    columns: [
      { name: "county", dataType: "varchar" },
      { name: "rows", dataType: "bigint" },
    ],
  });
  const settings: ChartGadgetSettings = {
    ...first,
    columns: {
      keyedBy: "columnId",
      vizConfig: {
        vizType: "pie",
        isDonut: false,
        withLabels: false,
        labelsType: "value",
        nameKey: bound.columns[0]!.id,
        valueKey: bound.columns[1]!.id,
      },
      registry: { ...bound.registry, columns: [...bound.registry.columns] },
    },
  };
  const nextSettings = applyDataQuestion({
    settings,
    question: { ...county, by: { columnName: "district" } },
  });
  const render = bindChartColumns({
    blockId: "b",
    settings: nextSettings,
    columns: [
      { name: "district", dataType: "varchar" },
      { name: "rows", dataType: "bigint" },
    ],
  });
  expect(render.vizConfig).toMatchObject({
    vizType: "pie",
    isDonut: false,
    withLabels: false,
    labelsType: "value",
    nameKey: render.columns[0]!.id,
    valueKey: render.columns[1]!.id,
  });
});

it("switches an automatic bar to a line when its grouping becomes a date", () => {
  const first = applyDataQuestion({
    settings: emptyChartSettings,
    question: county,
  });
  const question = {
    ...county,
    by: { columnName: "reported", every: "month" as const },
  };
  const nextSettings = applyDataQuestion({ settings: first, question });
  expect(nextSettings.columns.vizConfig.vizType).toBe("line");
});
