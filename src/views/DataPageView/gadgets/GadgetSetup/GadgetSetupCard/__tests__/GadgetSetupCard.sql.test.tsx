import { AsyncDuckDBConnection, VoidLogger } from "@duckdb/duckdb-wasm";
import { tableFromArrays, tableToIPC } from "apache-arrow";
import { expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { DuckDbStatementErrors } from "@/clients/DuckDbClient/duckDbRawQuery/DuckDbStatementErrors";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  startPendingQuery,
  drawGadgetSetup,
  gadgetSetupMock,
  initialChartSettings,
} from "./GadgetSetupCard.fixtures";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { AsyncDuckDB } from "@duckdb/duckdb-wasm";

// The shared fixture registers mocks before these subjects are loaded.
const { Logger } = await import("@/utils/Logger");
const { ChartGadgetSettings } =
  await import("../../../ChartGadget/ChartGadgetSettings");

it("shows the engine error under author-written SQL and writes only a successful run", async () => {
  const onChange = vi.fn();
  drawGadgetSetup({
    element: (
      <ChartGadgetSettings
        settings={initialChartSettings}
        onChange={onChange}
      />
    ),
  });
  fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), {
    target: { value: "SELECT missing" },
  });
  const engineError = new Error(
    JSON.stringify({ exception_type: "Binder", exception_message: "missing" }),
  );
  const runQuery = vi
    .fn()
    .mockResolvedValueOnce(tableToIPC(tableFromArrays({}), "file"))
    .mockRejectedValueOnce(engineError);
  const connection = new AsyncDuckDBConnection(
    createPartialDoubleForTest<AsyncDuckDB>({
      runQuery,
      logger: new VoidLogger(),
    }),
    17,
  );
  const client = createPartialDoubleForTest<DuckDbClientOperations>({
    connect: async () => {
      return connection;
    },
    closeConnection: vi.fn(),
    logger: Logger,
  });
  gadgetSetupMock.run
    .mockImplementationOnce(
      (options: { rawSql: string; includeStatementDiagnostics?: boolean }) => {
        return runDuckDbRawQuery({
          client,
          queryString: options.rawSql,
          options: {
            includeStatementDiagnostics: options.includeStatementDiagnostics,
          },
        });
      },
    )
    .mockResolvedValueOnce({});
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Binder Error: missing",
  );
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), {
    target: { value: "SELECT 3" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => {
    return expect(onChange.mock.lastCall?.[0]).toEqual({
      columns: initialChartSettings.columns,
      query: { sql: "SELECT 3" },
    });
  });
  expect(gadgetSetupMock.run).toHaveBeenLastCalledWith({
    rawSql: "SELECT 3",
    workspaceId: "workspace",
    includeStatementDiagnostics: true,
  });
});

it("requires the native statement diagnostic to match the author's SQL exactly", async () => {
  const error = new Error(
    JSON.stringify({ exception_type: "Binder", exception_message: "missing" }),
  );
  DuckDbStatementErrors.record(error, "SELECT missing ");
  gadgetSetupMock.run.mockRejectedValueOnce(error);
  const onChange = vi.fn();
  drawGadgetSetup({
    element: (
      <ChartGadgetSettings
        settings={initialChartSettings}
        onChange={onChange}
      />
    ),
  });
  fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), {
    target: { value: "SELECT missing" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "This couldn't run. Check your SQL and try again.",
  );
  expect(onChange).not.toHaveBeenCalled();
});

it("offers to replace hand-written SQL with data choices", () => {
  drawGadgetSetup({
    element: (
      <ChartGadgetSettings
        settings={{ ...initialChartSettings, query: { sql: "SELECT 1" } }}
        onChange={vi.fn()}
      />
    ),
  });
  expect(screen.queryByRole("combobox", { name: "Show" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Choose data instead" }));
  expect(screen.getByRole("combobox", { name: "Data" })).toBeTruthy();
});

it("keeps relation setup errors out of the SQL field", async () => {
  const onChange = vi.fn();
  drawGadgetSetup({
    element: (
      <ChartGadgetSettings
        settings={initialChartSettings}
        onChange={onChange}
      />
    ),
  });
  fireEvent.click(screen.getByText("Advanced"));
  const nested = new Error("private relation details");
  DuckDbStatementErrors.record(nested, "SELECT internal");
  gadgetSetupMock.run.mockRejectedValueOnce(nested);
  fireEvent.click(screen.getByText("Run"));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "This couldn't run. Check your SQL and try again.",
  );
  expect(screen.queryByText(nested.message)).toBeNull();
  expect(gadgetSetupMock.log).toHaveBeenCalledWith(nested, expect.anything());
  expect(onChange).not.toHaveBeenCalled();
});

it("runs only one read statement for a chart", async () => {
  const onChange = vi.fn();
  drawGadgetSetup({
    element: (
      <ChartGadgetSettings
        settings={initialChartSettings}
        onChange={onChange}
      />
    ),
  });
  fireEvent.click(screen.getByText("Advanced"));
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), {
    target: { value: "SELECT 1; DELETE FROM t" },
  });
  fireEvent.click(screen.getByText("Run"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(gadgetSetupMock.run).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});

it("accepts a DuckDB GROUP BY ALL statement", async () => {
  const onChange = vi.fn();
  const sql = 'SELECT county, count(*) FROM "a" GROUP BY ALL';
  drawGadgetSetup({
    element: (
      <ChartGadgetSettings
        settings={initialChartSettings}
        onChange={onChange}
      />
    ),
  });
  fireEvent.click(screen.getByText("Advanced"));
  fireEvent.change(screen.getByRole("textbox", { name: "SQL" }), {
    target: { value: sql },
  });
  gadgetSetupMock.run.mockResolvedValueOnce({});
  fireEvent.click(screen.getByText("Run"));
  await waitFor(() => {
    return expect(onChange.mock.lastCall?.[0].query).toEqual({ sql });
  });
});

it("keeps validation active across equivalent restored query metadata", async () => {
  const changed = vi.fn();
  const pending = Promise.withResolvers<void>();
  gadgetSetupMock.run.mockReturnValueOnce(pending.promise);
  const view = drawGadgetSetup({
    element: (
      <ChartGadgetSettings settings={initialChartSettings} onChange={changed} />
    ),
  });
  await startPendingQuery("Advanced");
  view.rerender(
    <ChartGadgetSettings
      settings={{
        ...initialChartSettings,
        query: {
          form: {
            order: "largest",
            by: { columnName: "county" },
            show: { type: "rows" },
            datasetId: "a",
          },
          sql: initialChartSettings.query.sql,
        },
      }}
      onChange={changed}
    />,
  );
  await act(async () => {
    pending.resolve();
    await pending.promise;
  });
  expect(changed.mock.lastCall?.[0].query).toEqual({ sql: "SELECT 2" });
});
