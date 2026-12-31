import { AsyncDuckDBConnection, VoidLogger } from "@duckdb/duckdb-wasm";
import { tableFromArrays, tableToIPC } from "apache-arrow";
import { expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { runDuckDbRawQuery } from "@/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery";
import { fireEvent, screen } from "@/test-utils";
import {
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

it.each(["transport", "Arrow decode"] as const)(
  "keeps %s failures from the actual query boundary out of the SQL field",
  async (kind) => {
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
    gadgetSetupMock.run.mockImplementationOnce(
      (options: { rawSql: string; includeStatementDiagnostics?: boolean }) => {
        return runDuckDbRawQuery({
          client,
          queryString: options.rawSql,
          options: {
            includeStatementDiagnostics: options.includeStatementDiagnostics,
          },
        });
      },
    );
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
    expect(screen.getByRole("textbox", { name: "SQL" })).toHaveValue(
      "SELECT missing",
    );
    expect(gadgetSetupMock.log).toHaveBeenCalledWith(
      expect.any(Error),
      expect.anything(),
    );
    expect(onChange).not.toHaveBeenCalled();
  },
);
