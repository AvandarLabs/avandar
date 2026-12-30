/** Exercises chart authoring with the workspace data and language service replaced at their boundaries. */
import { AvaQueryProvider } from "@avandar/query-hooks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AsyncDuckDBConnection, VoidLogger } from "@duckdb/duckdb-wasm";
import { tableFromArrays, tableToIPC } from "apache-arrow";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DuckDbStatementErrors } from "@/clients/DuckDbClient/duckDbRawQuery/DuckDbStatementErrors";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { Logger } from "@/utils/Logger";
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@/test-utils";
import { getMantineSelectDropdown, pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import { ChartGadgetSettings } from "../ChartGadget/ChartGadgetSettings";
import { GadgetPageContext } from "../GadgetPageContext";
import { useNLPQuery } from "@/views/DataExplorerApp/QueryForm/useNLPQuery";
import { GadgetSetupCard } from "./GadgetSetupCard";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { AsyncDuckDB } from "@duckdb/duckdb-wasm";
import type { ReactElement, ReactNode } from "react";

const mock = vi.hoisted(() => ({ workspaceId: "workspace", generate: vi.fn(), run: vi.fn(), notice: vi.fn(), log: vi.fn() }));
const datasets = [{ id: "b", name: "Beds", columns: [{ name: "beds", dataType: "bigint" }] }, { id: "a", name: "California COVID cases", columns: [{ name: "date", dataType: "date" }, { name: "cases", dataType: "bigint" }, { name: "county", dataType: "varchar" }] }];
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => ({ DatasetClient: { useGetAllDatasetsWithColumns: () => [datasets], getAll: async () => datasets } }));
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => ({ useCurrentWorkspace: () => ({ id: mock.workspaceId }) }));
vi.mock("@/clients/APIClient", () => ({ APIClient: { get: mock.generate } }));
vi.mock("@/utils/Logger", () => ({ Logger: { error: mock.log, log: vi.fn() } }));
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => ({ WorkspaceQuerySession: { runQuery: mock.run } }));
vi.mock("@/components/sql/sql-helpers/useSqlDisplayCatalog", () => ({ useSqlDisplayCatalog: () => ({ catalog: { datasets: [] } }) }));
vi.mock("@/components/sql/SqlEditor/SqlEditor", () => ({ SqlEditor: ({ value, onChange }: { value: string; onChange: (sql: string) => void }) => <textarea aria-label="SQL" value={value} onChange={event => onChange(event.currentTarget.value)} /> }));
vi.mock("@/components/VisualizationContainer/VizSettingsForm/VizSettingsFormBody/VizSettingsFormBody", () => ({ VizSettingsFormBody: () => null }));
const initial: Settings = { query: { sql: "SELECT 1", form: { datasetId: "a", show: { type: "rows" }, by: { columnName: "county" }, order: "largest" } }, columns: { keyedBy: "columnId", vizConfig: { vizType: "table" }, registry: { version: 1, scopeKey: "", sqlKey: "", columns: [] } }, topGroups: 12 };

function draw(element: ReactElement, pageData: string[] = []): ReturnType<typeof render> {
  const client = new QueryClient();
  return render(element, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><AvaQueryProvider onError={mock.notice}><GadgetPageContext.Provider value={{ getDatasetIds: () => pageData }}>{children}</GadgetPageContext.Provider></AvaQueryProvider></QueryClientProvider> });
}
beforeEach(() => { vi.clearAllMocks(); mock.run.mockReset(); mock.workspaceId = "workspace"; });

it("makes a chart from two choices, without typing", () => {
  const onChange = vi.fn();
  draw(<GadgetSetupCard kind="chart" onChange={onChange} />);
  pickMantineSelectOption("From", "California COVID cases");
  fireEvent.click(screen.getByRole("button", { name: "cases by month" }));
  expect(onChange.mock.lastCall?.[0]).toMatchObject({ columns: { vizConfig: { vizType: "line" } }, query: { sql: expect.stringContaining("date_trunc('month'") } });
});

it("lists page data first and preselects the single dataset", () => {
  draw(<GadgetSetupCard kind="chart" onChange={vi.fn()} />, ["a"]);
  expect(screen.getByRole("button", { name: "cases by month" })).toBeTruthy();
  fireEvent.click(screen.getByRole("combobox", { name: "From" }));
  const dropdown = within(getMantineSelectDropdown("From"));
  expect(dropdown.getAllByRole("option", { hidden: true }).map(option => option.textContent)).toEqual(["California COVID cases", "Beds"]);
  expect(dropdown.getByText("On this page")).toBeTruthy();
  expect(dropdown.getByText("Other data")).toBeTruthy();
});

it("keeps the failed question and reports inline, then replaces the plain choices on success", async () => {
  const onChange = vi.fn();
  draw(<ChartGadgetSettings settings={initial} onChange={onChange} />);
  mock.generate.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ sql: "SELECT 2" });
  fireEvent.click(screen.getByRole("button", { name: "Ask in your own words" }));
  const input = screen.getByRole("textbox", { name: "Your question" });
  fireEvent.change(input, { target: { value: "Which counties?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  expect((await screen.findByRole("alert")).textContent).toBe("We couldn't turn this into a chart. Try other words, or choose data instead.");
  expect(input).toHaveValue("Which counties?");
  expect(mock.notice).not.toHaveBeenCalled();
  expect(mock.log).toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
  expect(onChange.mock.lastCall?.[0]).toEqual({ columns: initial.columns, query: { sql: "SELECT 2", question: "Which counties?" } });
});

it("shows the engine error under author-written SQL and writes only a successful run", async () => {
  const onChange = vi.fn();
  draw(<ChartGadgetSettings settings={initial} onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), { target: { value: "SELECT missing" } });
  const engineError = new Error(JSON.stringify({ exception_type: "Binder", exception_message: "missing" }));
  const runQuery = vi.fn()
    .mockResolvedValueOnce(tableToIPC(tableFromArrays({}), "file"))
    .mockRejectedValueOnce(engineError);
  const connection = new AsyncDuckDBConnection(
    createPartialDoubleForTest<AsyncDuckDB>({ runQuery, logger: new VoidLogger() }),
    17,
  );
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => connection,
    closeConnection: vi.fn(),
    logger: Logger,
  });
  mock.run.mockImplementationOnce((options: { rawSql: string; includeStatementDiagnostics?: boolean }) => {
    return runDuckDbRawQuery({ client, queryString: options.rawSql, options: { includeStatementDiagnostics: options.includeStatementDiagnostics } });
  }).mockResolvedValueOnce({});
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Binder Error: missing");
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), { target: { value: "SELECT 3" } });
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => expect(onChange.mock.lastCall?.[0]).toEqual({ columns: initial.columns, query: { sql: "SELECT 3" } }));
  expect(mock.run).toHaveBeenLastCalledWith({ rawSql: "SELECT 3", workspaceId: "workspace", includeStatementDiagnostics: true });
});

it.each(["transport", "Arrow decode"] as const)("keeps %s failures from the actual query boundary out of the SQL field", async (kind) => {
  const runQuery = vi.fn(async (_connectionId: number, sql: string) => {
    if (sql === "SET errors_as_json = true") {
      return tableToIPC(tableFromArrays({}), "file");
    }
    if (kind === "transport") {
      throw new Error("Binder Error: private worker transport details");
    }
    return new TextEncoder().encode("ARROW1 broken IPC footer ARROW1");
  });
  const connection = new AsyncDuckDBConnection(
    createPartialDoubleForTest<AsyncDuckDB>({ runQuery, logger: new VoidLogger() }),
    17,
  );
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => connection,
    closeConnection: vi.fn(),
    logger: Logger,
  });
  mock.run.mockImplementationOnce((options: { rawSql: string; includeStatementDiagnostics?: boolean }) => {
    return runDuckDbRawQuery({ client, queryString: options.rawSql, options: { includeStatementDiagnostics: options.includeStatementDiagnostics } });
  });
  const onChange = vi.fn();
  draw(<ChartGadgetSettings settings={initial} onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), { target: { value: "SELECT missing" } });
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  expect((await screen.findByRole("alert")).textContent).toBe("This couldn't run. Check your SQL and try again.");
  expect(screen.getByRole("textbox", { name: "SQL" })).toHaveValue("SELECT missing");
  expect(mock.log).toHaveBeenCalledWith(expect.any(Error), expect.anything());
  expect(onChange).not.toHaveBeenCalled();
});

it("requires the native statement diagnostic to match the author's SQL exactly", async () => {
  const error = new Error(JSON.stringify({ exception_type: "Binder", exception_message: "missing" }));
  DuckDbStatementErrors.record(error, "SELECT missing ");
  mock.run.mockRejectedValueOnce(error);
  const onChange = vi.fn();
  draw(<ChartGadgetSettings settings={initial} onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), { target: { value: "SELECT missing" } });
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  expect((await screen.findByRole("alert")).textContent).toBe("This couldn't run. Check your SQL and try again.");
  expect(onChange).not.toHaveBeenCalled();
});

it("offers to replace hand-written SQL with data choices", () => {
  draw(<ChartGadgetSettings settings={{ ...initial, query: { sql: "SELECT 1" } }} onChange={vi.fn()} />);
  expect(screen.queryByRole("combobox", { name: "Show" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Choose data instead" }));
  expect(screen.getByRole("combobox", { name: "Data" })).toBeTruthy();
});

it("keeps the general notice for authors in the existing editor", async () => {
  function EditorButton(): ReactElement {
    const [ask] = useNLPQuery({ workspaceId: "workspace" as Workspace.Id, onSuccess: vi.fn() });
    return <button onClick={() => ask({ prompt: "question" })}>Ask</button>;
  }
  mock.generate.mockRejectedValueOnce(new Error("offline"));
  draw(<EditorButton />);
  fireEvent.click(screen.getByText("Ask"));
  await waitFor(() => expect(mock.notice).toHaveBeenCalledTimes(1));
});

it("keeps relation setup errors out of the SQL field", async () => {
  const onChange = vi.fn();
  draw(<ChartGadgetSettings settings={initial} onChange={onChange} />);
  fireEvent.click(screen.getByText("Advanced"));
  const nested = new Error("private relation details");
  DuckDbStatementErrors.record(nested, "SELECT internal");
  mock.run.mockRejectedValueOnce(nested);
  fireEvent.click(screen.getByText("Run"));
  expect((await screen.findByRole("alert")).textContent).toBe("This couldn't run. Check your SQL and try again.");
  expect(screen.queryByText(nested.message)).toBeNull();
  expect(mock.log).toHaveBeenCalledWith(nested, expect.anything());
  expect(onChange).not.toHaveBeenCalled();
});

it("runs only one read statement for a chart", async () => {
  const onChange = vi.fn();
  draw(<ChartGadgetSettings settings={initial} onChange={onChange} />);
  fireEvent.click(screen.getByText("Advanced"));
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), { target: { value: "SELECT 1; DELETE FROM t" } });
  fireEvent.click(screen.getByText("Run"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(mock.run).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});

it("updates the visible group limit when the author changes the drawing", () => {
  const onChange = vi.fn();
  draw(<ChartGadgetSettings settings={initial} onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: "Pie" }));
  expect(onChange.mock.lastCall?.[0]).toMatchObject({ topGroups: 8, query: initial.query, columns: { vizConfig: { vizType: "pie" } } });
});

it("can stop a pending question without a late answer changing the chart", async () => {
  const deferred = Promise.withResolvers<{ sql: string }>();
  mock.generate.mockReturnValueOnce(deferred.promise);
  const onChange = vi.fn();
  draw(<GadgetSetupCard kind="chart" onChange={onChange} />);
  fireEvent.click(screen.getByText("Ask in your own words"));
  const field = screen.getByRole("textbox", { name: "Your question" });
  fireEvent.change(field, { target: { value: "How many?" } });
  fireEvent.click(screen.getByText("Ask"));
  await waitFor(() => expect(mock.generate).toHaveBeenCalled());
  expect(field).toHaveAttribute("readonly");
  fireEvent.click(screen.getByText("Stop"));
  expect(mock.generate.mock.lastCall?.[0].signal.aborted).toBe(true);
  deferred.resolve({ sql: "SELECT 2" });
  await act(async () => { await deferred.promise; });
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Ask" })).toBeEnabled();
});

it("hides asking in words while offline", () => {
  draw(<GadgetSetupCard kind="chart" onChange={vi.fn()} />);
  fireEvent(window, new Event("offline"));
  try {
    expect(screen.queryByRole("button", { name: "Ask in your own words" })).toBeNull();
  } finally {
    fireEvent(window, new Event("online"));
  }
});

it("keeps the question when the language service returns no answer", async () => {
  const onChange = vi.fn();
  mock.generate.mockResolvedValueOnce({ sql: "  " });
  draw(<GadgetSetupCard kind="chart" onChange={onChange} />);
  fireEvent.click(screen.getByText("Ask in your own words"));
  fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), { target: { value: "Which counties?" } });
  fireEvent.click(screen.getByText("Ask"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
});

it("accepts a DuckDB GROUP BY ALL statement", async () => {
  const onChange = vi.fn();
  const sql = 'SELECT county, count(*) FROM "a" GROUP BY ALL';
  draw(<ChartGadgetSettings settings={initial} onChange={onChange} />);
  fireEvent.click(screen.getByText("Advanced"));
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), { target: { value: sql } });
  mock.run.mockResolvedValueOnce({});
  fireEvent.click(screen.getByText("Run"));
  await waitFor(() => expect(onChange.mock.lastCall?.[0].query).toEqual({ sql }));
});

it("shows the author's original question above the way back", () => {
  draw(<ChartGadgetSettings settings={{ ...initial, query: { sql: "SELECT 1", question: "cases by age" } }} onChange={vi.fn()} />);
  expect(screen.getByText("Set by your question: 'cases by age'")).toBeTruthy();
});

function ControlledChart({ onChange }: { onChange: (value: Settings) => void }): ReactElement {
  const [settings, setSettings] = useState(initial);
  return <ChartGadgetSettings settings={settings} onChange={next => { setSettings(next); onChange(next); }} />;
}

it("keeps Bars across a date regroup after the author picks Pie then Bars", () => {
  const changed = vi.fn();
  draw(<ControlledChart onChange={changed} />);
  fireEvent.click(screen.getByRole("button", { name: "Pie" }));
  fireEvent.click(screen.getByRole("button", { name: "Bars" }));
  pickMantineSelectOption("By", "date");
  expect(changed.mock.lastCall?.[0]).toMatchObject({ query: { form: { by: { columnName: "date" } } }, columns: { vizConfig: { vizType: "bar" } } });
});

async function startPendingQuery(mode: "Advanced" | "Ask in your own words"): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: mode }));
  if (mode === "Advanced") {
    fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), { target: { value: "SELECT 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => expect(mock.run).toHaveBeenCalled());
  } else {
    fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), { target: { value: "How many?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(mock.generate).toHaveBeenCalled());
  }
}

it.each(["Advanced", "Ask in your own words"] as const)("keeps concurrent drawing changes when %s completes", async mode => {
  const changed = vi.fn();
  const reply = Promise.withResolvers<{ sql: string }>();
  (mode === "Advanced" ? mock.run : mock.generate).mockReturnValueOnce(reply.promise);
  draw(<ControlledChart onChange={changed} />);
  await startPendingQuery(mode);
  fireEvent.click(screen.getByRole("button", { name: "Pie" }));
  await act(async () => { reply.resolve({ sql: "SELECT 2" }); await reply.promise; });
  expect(changed.mock.lastCall?.[0]).toMatchObject({ query: { sql: "SELECT 2" }, columns: { vizConfig: { vizType: "pie" } } });
});

it.each(["Advanced", "Ask in your own words"] as const)("ignores a late %s response after changing workspaces", async mode => {
  const changed = vi.fn();
  const reply = Promise.withResolvers<{ sql: string }>();
  (mode === "Advanced" ? mock.run : mock.generate).mockReturnValueOnce(reply.promise);
  const view = draw(<ChartGadgetSettings settings={initial} onChange={changed} />);
  await startPendingQuery(mode);
  mock.workspaceId = "another-workspace";
  view.rerender(<ChartGadgetSettings settings={initial} onChange={changed} />);
  await act(async () => { reply.resolve({ sql: "SELECT 2" }); await reply.promise; });
  expect(changed).not.toHaveBeenCalled();
});

it.each(["Advanced", "Ask in your own words"] as const)("ignores a late %s response after replacing the base query", async mode => {
  const changed = vi.fn();
  const reply = Promise.withResolvers<{ sql: string }>();
  (mode === "Advanced" ? mock.run : mock.generate).mockReturnValueOnce(reply.promise);
  const view = draw(<ChartGadgetSettings settings={initial} onChange={changed} />);
  await startPendingQuery(mode);
  view.rerender(<ChartGadgetSettings settings={{ ...initial, query: { sql: "SELECT 3" } }} onChange={changed} />);
  await act(async () => { reply.resolve({ sql: "SELECT 2" }); await reply.promise; });
  expect(changed).not.toHaveBeenCalled();
});

it("makes a total with one answer when the selected data has only a measure", () => {
  const changed = vi.fn();
  draw(<GadgetSetupCard kind="chart" onChange={changed} />);
  pickMantineSelectOption("From", "Beds");
  fireEvent.click(screen.getByRole("button", { name: "Total beds" }));
  expect(changed.mock.lastCall?.[0]).toMatchObject({
    query: { form: { datasetId: "b", show: { type: "sum", columnName: "beds" } }, sql: 'SELECT sum("beds") AS "beds" FROM "b"' },
  });
});

it.each(["Advanced", "Ask in your own words"] as const)("discards pending %s when another edit replaces the query metadata but keeps its SQL", async mode => {
  const changed = vi.fn();
  const pending = Promise.withResolvers<{ sql: string }>();
  (mode === "Advanced" ? mock.run : mock.generate).mockReturnValueOnce(pending.promise);
  draw(<ControlledChart onChange={changed} />);
  await startPendingQuery(mode);
  if (mode === "Advanced") {
    mock.generate.mockResolvedValueOnce({ sql: initial.query.sql });
    await startPendingQuery("Ask in your own words");
  } else {
    mock.run.mockResolvedValueOnce({});
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
  }
  await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
  expect(changed.mock.lastCall?.[0].query).toEqual(mode === "Advanced" ? { sql: initial.query.sql, question: "How many?" } : { sql: initial.query.sql });
  await act(async () => { pending.resolve({ sql: "SELECT 2" }); await pending.promise; });
  expect(changed).toHaveBeenCalledTimes(1);
});

it("keeps validation active across equivalent restored query metadata", async () => {
  const changed = vi.fn();
  const pending = Promise.withResolvers<void>();
  mock.run.mockReturnValueOnce(pending.promise);
  const view = draw(<ChartGadgetSettings settings={initial} onChange={changed} />);
  await startPendingQuery("Advanced");
  view.rerender(<ChartGadgetSettings settings={{ ...initial, query: {
    form: { order: "largest", by: { columnName: "county" }, show: { type: "rows" }, datasetId: "a" },
    sql: initial.query.sql,
  } }} onChange={changed} />);
  await act(async () => { pending.resolve(); await pending.promise; });
  expect(changed.mock.lastCall?.[0].query).toEqual({ sql: "SELECT 2" });
});

it("keeps an explicitly selected pie when its labels become months", () => {
  const changed = vi.fn();
  draw(<ControlledChart onChange={changed} />);
  fireEvent.click(screen.getByRole("button", { name: "Pie" }));
  pickMantineSelectOption("By", "date");
  expect(changed.mock.lastCall?.[0]).toMatchObject({
    query: { form: { by: { columnName: "date", every: "month" } } },
    columns: { vizConfig: { vizType: "pie", vizTypeChosenByAuthor: true } },
  });
});
