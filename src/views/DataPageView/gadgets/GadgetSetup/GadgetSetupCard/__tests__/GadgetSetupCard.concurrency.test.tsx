import { expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  startPendingQuery,
  drawGadgetSetup,
  gadgetSetupMock,
  initialChartSettings,
} from "./GadgetSetupCard.fixtures";

// The shared fixture registers mocks before these subjects are loaded.
const { ChartGadgetSettings } =
  await import("../../../ChartGadget/ChartGadgetSettings");
const { ControlledChart } = await import("./ControlledChart.testUtils");

it.each(["Advanced", "Ask in your own words"] as const)(
  "keeps concurrent drawing changes when %s completes",
  async (mode) => {
    const changed = vi.fn();
    const reply = Promise.withResolvers<{ sql: string }>();
    (mode === "Advanced"
      ? gadgetSetupMock.run
      : gadgetSetupMock.generate
    ).mockReturnValueOnce(reply.promise);
    drawGadgetSetup({ element: <ControlledChart onChange={changed} /> });
    await startPendingQuery(mode);
    fireEvent.click(screen.getByRole("button", { name: "Pie" }));
    await act(async () => {
      reply.resolve({ sql: "SELECT 2" });
      await reply.promise;
    });
    expect(changed.mock.lastCall?.[0]).toMatchObject({
      query: { sql: "SELECT 2" },
      columns: { vizConfig: { vizType: "pie" } },
    });
  },
);

it.each(["Advanced", "Ask in your own words"] as const)(
  "ignores a late %s response after changing workspaces",
  async (mode) => {
    const changed = vi.fn();
    const reply = Promise.withResolvers<{ sql: string }>();
    (mode === "Advanced"
      ? gadgetSetupMock.run
      : gadgetSetupMock.generate
    ).mockReturnValueOnce(reply.promise);
    const view = drawGadgetSetup({
      element: (
        <ChartGadgetSettings
          settings={initialChartSettings}
          onChange={changed}
        />
      ),
    });
    await startPendingQuery(mode);
    gadgetSetupMock.workspaceId = "another-workspace";
    view.rerender(
      <ChartGadgetSettings
        settings={initialChartSettings}
        onChange={changed}
      />,
    );
    await act(async () => {
      reply.resolve({ sql: "SELECT 2" });
      await reply.promise;
    });
    expect(changed).not.toHaveBeenCalled();
  },
);

it.each(["Advanced", "Ask in your own words"] as const)(
  "ignores a late %s response after replacing the base query",
  async (mode) => {
    const changed = vi.fn();
    const reply = Promise.withResolvers<{ sql: string }>();
    (mode === "Advanced"
      ? gadgetSetupMock.run
      : gadgetSetupMock.generate
    ).mockReturnValueOnce(reply.promise);
    const view = drawGadgetSetup({
      element: (
        <ChartGadgetSettings
          settings={initialChartSettings}
          onChange={changed}
        />
      ),
    });
    await startPendingQuery(mode);
    view.rerender(
      <ChartGadgetSettings
        settings={{ ...initialChartSettings, query: { sql: "SELECT 3" } }}
        onChange={changed}
      />,
    );
    await act(async () => {
      reply.resolve({ sql: "SELECT 2" });
      await reply.promise;
    });
    expect(changed).not.toHaveBeenCalled();
  },
);

it.each(["Advanced", "Ask in your own words"] as const)(
  "discards pending %s when another edit replaces the query metadata but keeps its SQL",
  async (mode) => {
    const changed = vi.fn();
    const pending = Promise.withResolvers<{ sql: string }>();
    (mode === "Advanced"
      ? gadgetSetupMock.run
      : gadgetSetupMock.generate
    ).mockReturnValueOnce(pending.promise);
    drawGadgetSetup({ element: <ControlledChart onChange={changed} /> });
    await startPendingQuery(mode);
    if (mode === "Advanced") {
      gadgetSetupMock.generate.mockResolvedValueOnce({
        sql: initialChartSettings.query.sql,
      });
      await startPendingQuery("Ask in your own words");
    } else {
      gadgetSetupMock.run.mockResolvedValueOnce({});
      fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
      fireEvent.click(screen.getByRole("button", { name: "Run" }));
    }
    await waitFor(() => {
      return expect(changed).toHaveBeenCalledTimes(1);
    });
    expect(changed.mock.lastCall?.[0].query).toEqual(
      mode === "Advanced"
        ? { sql: initialChartSettings.query.sql, question: "How many?" }
        : { sql: initialChartSettings.query.sql },
    );
    await act(async () => {
      pending.resolve({ sql: "SELECT 2" });
      await pending.promise;
    });
    expect(changed).toHaveBeenCalledTimes(1);
  },
);
