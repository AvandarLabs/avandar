/** Exercises real chart settings and SQL editing against executed result schemas. */
import { EditorView } from "@codemirror/view";
import { AvaQueryProvider } from "@avandar/query-hooks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { applyDataQuestion, emptyChartSettings } from "../ChartGadget/applyDataQuestion/applyDataQuestion";
import { bindChartColumns } from "../ChartGadget/bindChartColumns/bindChartColumns";
import { ChartGadgetSettings } from "../ChartGadget/ChartGadgetSettings";
import { GadgetSettingsContext } from "../GadgetSettingsContext";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { ReactElement } from "react";

const run = vi.hoisted(() => {
  return vi.fn();
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: run } };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return { useCurrentWorkspace: () => ({ id: "workspace" }) };
});
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return { useSetupDatasets: () => [] };
});
vi.mock("@/components/sql/sql-helpers/useSqlDisplayCatalog", () => {
  return { useSqlDisplayCatalog: () => ({ catalog: { datasets: [] } }) };
});

const columns: QueryResult.Column[] = [
  { name: "county", dataType: "varchar" },
  { name: "cases", dataType: "double" },
];
const sql = 'SELECT county, sum(cases) AS cases FROM a GROUP BY 1';

function _draw(element: ReactElement): ReturnType<typeof render> {
  const client = new QueryClient();
  return render(element, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>
        <AvaQueryProvider onError={vi.fn()}>{children}</AvaQueryProvider>
      </QueryClientProvider>
    ),
  });
}

function _saved(query: string = sql, resultColumns = columns): Settings {
  const first = bindChartColumns({
    blockId: "b",
    settings: {
      query: { sql: query },
      columns: {
        keyedBy: "columnName",
        vizConfig: {
          vizType: "bar",
          layout: "group",
          withLegend: false,
          xAxisKey: resultColumns[0]!.name,
          series: [{ key: resultColumns[1]!.name, renderAs: "bar" }],
        },
      },
    },
    columns: resultColumns,
  });
  return {
    query: { sql: query },
    columns: {
      keyedBy: "columnId",
      registry: { ...first.registry, columns: [...first.registry.columns] },
      vizConfig: {
        ...first.vizConfig,
        vizType: "bar",
        layout: "group",
        withLegend: false,
        xAxisKey: first.columns[0]!.id,
        series: [
          {
            key: first.columns[1]!.id,
            renderAs: "bar",
            label: "Cases!",
            color: "#123456",
          },
          createPartialDoubleForTest<
            Extract<AvaVizConfig.T, { vizType: "bar" }>["series"][number]
          >({
            key: undefined,
            renderAs: "line",
            label: "Still choosing",
            color: "#654321",
          }),
        ],
      },
    },
  };
}

async function _runSql(query: string): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Advanced", exact: true }));
  const content = await screen.findByRole("textbox", { name: "SQL" });
  const editor = EditorView.findFromDOM(content);
  if (!editor) {
    throw new Error("The SQL editor was not mounted");
  }
  act(() => {
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: query },
    });
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Run", exact: true }));
  });
}

it.each([
  ["aggregation", sql, sql.replace("sum", "avg")],
  ["JOIN", 'SELECT a.county, sum(a.cases) AS cases FROM a JOIN b ON a.id = b.id GROUP BY 1', 'SELECT a.county, sum(a.cases) AS cases FROM a JOIN b ON a.id = b.id GROUP BY 1 LIMIT 5'],
  ["WITH", 'WITH c AS (SELECT * FROM a) SELECT county, sum(cases) AS cases FROM c GROUP BY 1', 'WITH c AS (SELECT * FROM a) SELECT county, sum(cases) AS cases FROM c GROUP BY 1 LIMIT 5'],
  ["GROUP BY ALL", 'SELECT county, sum(cases) AS cases FROM a GROUP BY ALL', 'SELECT county, sum(cases) AS cases FROM a GROUP BY ALL LIMIT 5'],
])("retains styled series and drafts after a confirmed %s edit", async (_kind, before, after) => {
  const changed = vi.fn();
  run.mockResolvedValueOnce({ id: "result", columns, data: [{ county: "Current", cases: 2 }], numRows: 1 });
  _draw(<ChartGadgetSettings settings={_saved(before)} onChange={changed} />);
  await _runSql(after);
  await waitFor(() => expect(changed).toHaveBeenCalledOnce());
  const saved = changed.mock.lastCall![0] as Settings;
  const bound = bindChartColumns({ blockId: "b", settings: saved, columns });
  expect(AvaVizConfigs.toUiVizConfig({ config: bound.vizConfig, columns: bound.columns }).config).toMatchObject({ xAxisKey: "county", series: [{ key: "cases" }] });
  expect(saved.columns.vizConfig).toMatchObject({ series: [{ label: "Cases!", color: "#123456" }, { key: undefined, renderAs: "line", label: "Still choosing", color: "#654321" }] });
  expect(saved.columns.keyedBy === "columnId" && saved.columns.registry.sqlKey).toBe(after);
});

it("clears a series with duplicate result names without dropping its styling or draft", async () => {
  const changed = vi.fn();
  run.mockResolvedValueOnce({ id: "result", columns: [columns[0]!, columns[1]!, columns[1]!], data: [], numRows: 0 });
  _draw(<ChartGadgetSettings settings={_saved()} onChange={changed} />);
  await _runSql(`${sql} LIMIT 5`);
  await waitFor(() => expect(changed).toHaveBeenCalledOnce());
  const saved = changed.mock.lastCall![0] as Settings;
  expect(saved.columns.vizConfig).toMatchObject({ series: [{ key: undefined, label: "Cases!", color: "#123456" }, { key: undefined, label: "Still choosing" }] });
  const bound = bindChartColumns({ blockId: "b", settings: saved, columns: [columns[0]!, columns[1]!, columns[1]!] });
  expect(AvaVizConfigs.isSatisfiedByColumns({ config: bound.vizConfig, columns: bound.columns })).toBe(false);
  expect(screen.getByRole("button", { name: "Colors and labels" })).toBeTruthy();
});

it("saves a drawing against the current question registry while the context shows old rows", () => {
  const question = { datasetId: "a", show: { type: "rows" as const }, by: { columnName: "county" } };
  const oldColumns: QueryResult.Column[] = [{ name: "county", dataType: "varchar" }, { name: "rows", dataType: "bigint" }];
  const initial = applyDataQuestion({ settings: emptyChartSettings, question });
  const first = bindChartColumns({ blockId: "b", settings: initial, columns: oldColumns });
  const settings = applyDataQuestion({ settings: { ...initial, columns: { keyedBy: "columnId", vizConfig: first.vizConfig, registry: { ...first.registry, columns: [...first.registry.columns] } } }, question: { ...question, by: { columnName: "district" } } });
  const changed = vi.fn();
  _draw(<GadgetSettingsContext.Provider value={{ blockId: "b", result: { ...QueryResult.makeEmpty(), columns: oldColumns, data: [{ county: "Old", rows: 2 }], numRows: 1 }, isPlaceholderData: true }}><ChartGadgetSettings settings={settings} onChange={changed} /></GadgetSettingsContext.Provider>);
  expect(changed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Line", exact: true }));
  const saved = changed.mock.lastCall![0] as Settings;
  expect(saved.columns.keyedBy === "columnId" && saved.columns.registry.columns.map((column) => column.name)).toEqual(["district", "rows"]);
  const bound = bindChartColumns({ blockId: "b", settings: saved, columns: [{ name: "district", dataType: "varchar" }, oldColumns[1]!] });
  expect(AvaVizConfigs.toUiVizConfig({ config: bound.vizConfig, columns: bound.columns }).config).toMatchObject({ vizType: "line", xAxisKey: "district" });
});

it("projects a drawing saved while the context shows old rows", () => {
  const oldSql = 'SELECT county AS obsolete_county, sum(cases) AS cases FROM a GROUP BY ALL';
  const oldColumns: QueryResult.Column[] = [{ name: "obsolete_county", dataType: "varchar" }, columns[1]!];
  const settings = _saved(oldSql, oldColumns);
  const next = { ...settings, query: { sql: "SELECT 'current' AS district, sum(2) AS cases GROUP BY ALL", question: "made-up name" } };
  const changed = vi.fn();
  _draw(<GadgetSettingsContext.Provider value={{ blockId: "b", result: { ...QueryResult.makeEmpty(), columns: oldColumns }, isPlaceholderData: true }}><ChartGadgetSettings settings={next} onChange={changed} /></GadgetSettingsContext.Provider>);
  fireEvent.click(screen.getByRole("button", { name: "Line", exact: true }));
  const saved = changed.mock.lastCall![0] as Settings;
  expect(saved.columns.keyedBy === "columnId" && saved.columns.registry.sqlKey).toBe(oldSql);
  const serialized = JSON.stringify(GadgetDescriptors.openBlock({ kind: "chart", settings: saved })?.toPublished());
  expect(serialized).not.toContain(oldSql);
  expect(serialized).not.toContain("obsolete_county");
  expect(serialized).not.toContain("made-up name");
});

it("saves only executed columns after a successful SQL replacement", async () => {
  const changed = vi.fn();
  const currentColumns: QueryResult.Column[] = [{ name: "district", dataType: "varchar" }, columns[1]!];
  const after = "SELECT 'current' AS district, sum(2) AS cases GROUP BY ALL";
  run.mockResolvedValueOnce({ ...QueryResult.makeEmpty(), columns: currentColumns, data: [{ district: "current", cases: 2 }], numRows: 1 });
  _draw(<ChartGadgetSettings settings={_saved()} onChange={changed} />);
  await _runSql(after);
  await waitFor(() => expect(changed).toHaveBeenCalledOnce());
  const saved = changed.mock.lastCall![0] as Settings;
  expect(saved.columns.keyedBy === "columnId" && saved.columns.registry.columns.map((column) => column.name)).toEqual(["district", "cases"]);
  expect(saved.columns.keyedBy === "columnId" && saved.columns.registry.sqlKey).toBe(after);
  const bound = bindChartColumns({ blockId: "b", settings: saved, columns: currentColumns });
  expect(AvaVizConfigs.toUiVizConfig({ config: bound.vizConfig, columns: bound.columns }).config).toMatchObject({ xAxisKey: "district", series: [{ key: "cases" }] });
});

it("lets the author restore unresolved slots through Colors and labels", async () => {
  const saved = _saved();
  if (saved.columns.keyedBy !== "columnId") { throw new Error("Expected ID-keyed settings"); }
  const broken: Settings = { ...saved, columns: { ...saved.columns, registry: { ...saved.columns.registry, columns: [] } } };
  const result = { ...QueryResult.makeEmpty(), columns };
  const changed = vi.fn();
  const view = _draw(<GadgetSettingsContext.Provider value={{ blockId: "b", result }}><ChartGadgetSettings settings={broken} onChange={changed} /></GadgetSettingsContext.Provider>);
  fireEvent.click(screen.getByRole("button", { name: "Colors and labels" }));
  fireEvent.click(screen.getAllByRole("combobox", { name: "Column", exact: true })[0]!);
  fireEvent.click(await screen.findByRole("option", { name: "cases", exact: true }));
  const withSeries = changed.mock.lastCall![0] as Settings;
  view.rerender(<GadgetSettingsContext.Provider value={{ blockId: "b", result }}><ChartGadgetSettings settings={withSeries} onChange={changed} /></GadgetSettingsContext.Provider>);
  fireEvent.click(screen.getByRole("combobox", { name: "X axis", exact: true }));
  fireEvent.click(await screen.findByRole("option", { name: "county", exact: true }));
  const repaired = changed.mock.lastCall![0] as Settings;
  const bound = bindChartColumns({ blockId: "b", settings: repaired, columns });
  expect(AvaVizConfigs.toUiVizConfig({ config: bound.vizConfig, columns: bound.columns }).config).toMatchObject({ xAxisKey: "county", series: [{ key: "cases" }] });
});
