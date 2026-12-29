/**
 * A chart request in the Data Explorer can come back as a dashboard chart
 * block. With no dashboard open, the explorer runs the chart's SQL and shows
 * it as that chart type, rather than claiming a dashboard got a block.
 */
import { Model } from "@avandar/models";
import { waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DATASET_A_ID,
  makeSqlFromDatasetId,
  WORKSPACE_A_QUESTION,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.fixtures";
import {
  getLastAssistantText,
  renderAppAt,
  resetHarness,
  respondWithSql,
  sendChatMessage,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.harness";
import {
  apiPostMock,
  harness,
  runQueryMock,
} from "@/components/ChatPanel/useAvandarChatRuntime/__tests__/useAvandarChatRuntime.mocks";

beforeEach(() => {
  resetHarness();
  runQueryMock.mockResolvedValue({
    result: {
      id: "chart-rows",
      columns: [
        { name: "region", dataType: "varchar" },
        { name: "casos", dataType: "double" },
      ],
      data: [{ region: "norte", casos: 3 }],
      numRows: 1,
    },
    didAutoLimit: false,
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("useAvandarChatRuntime chart blocks in the Data Explorer", () => {
  it("runs a chart block's SQL in the explorer as that chart type", async () => {
    await renderAppAt("/alpha/data-explorer");
    apiPostMock.mockResolvedValueOnce(
      Model.make("ChatResponse", {
        assistantText: "Weekly cases over the whole period.",
        dashboardBlock: {
          kind: "DataViz",
          prompt: "Cases over time",
          sql: makeSqlFromDatasetId(DATASET_A_ID),
          vizType: "line",
        },
      }),
    );

    await sendChatMessage(WORKSPACE_A_QUESTION);

    await waitFor(() => {
      expect(harness.explorerState?.rawSql).toBe(
        makeSqlFromDatasetId(DATASET_A_ID),
      );
      expect(harness.explorerState?.vizConfig).toMatchObject({
        vizType: "line",
        xAxisKey: expect.any(String),
        series: [{ key: expect.any(String) }],
      });
    });
    expect(getLastAssistantText()).toBe("Weekly cases over the whole period.");
  });

  it("shows the table when the next answer has no chart and other columns", async () => {
    await renderAppAt("/alpha/data-explorer");
    apiPostMock.mockResolvedValueOnce(
      Model.make("ChatResponse", {
        assistantText: "Cases by region.",
        dashboardBlock: {
          kind: "DataViz",
          prompt: "Cases by region",
          sql: makeSqlFromDatasetId(DATASET_A_ID),
          vizType: "bar",
        },
      }),
    );
    await sendChatMessage(WORKSPACE_A_QUESTION);
    await waitFor(() => {
      expect(harness.explorerState?.vizConfig).toMatchObject({
        vizType: "bar",
        series: [expect.anything()],
      });
    });

    const tableSql = `SELECT "municipio", "fecha" FROM "${DATASET_A_ID}"`;
    runQueryMock.mockResolvedValueOnce({
      result: {
        id: "table-rows",
        columns: [
          { name: "municipio", dataType: "varchar" },
          { name: "fecha", dataType: "date" },
        ],
        data: [{ municipio: "centro", fecha: "2025-01-01" }],
        numRows: 1,
      },
      didAutoLimit: false,
    });
    respondWithSql(tableSql);
    await sendChatMessage("lista los municipios");

    await waitFor(() => {
      expect(harness.explorerState?.rawSql).toBe(tableSql);
      expect(harness.explorerState?.vizConfig).toStrictEqual({
        vizType: "table",
      });
    });
  });

  it("says a heading block needs a dashboard instead of claiming it was added", async () => {
    await renderAppAt("/alpha/data-explorer");
    apiPostMock.mockResolvedValueOnce(
      Model.make("ChatResponse", {
        assistantText: "Added a heading to your dashboard.",
        dashboardBlock: { kind: "HeadingBlock", text: "COVID in the US" },
      }),
    );

    await sendChatMessage(WORKSPACE_A_QUESTION);

    expect(getLastAssistantText()).toBe(
      "I can only add that to a dashboard. Open a dashboard and ask me again there.",
    );
  });

  it("treats a Map block as dashboard-only in Data Explorer and runs no SQL", async () => {
    await renderAppAt("/alpha/data-explorer");
    apiPostMock.mockResolvedValueOnce(
      Model.make("ChatResponse", {
        assistantText: "Added a map to your dashboard.",
        dashboardBlock: {
          kind: "Map",
          mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
        },
      }),
    );

    await sendChatMessage(WORKSPACE_A_QUESTION);

    expect(runQueryMock).not.toHaveBeenCalled();
    expect(getLastAssistantText()).toContain("only add that to a dashboard");
  });
});
