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
    result: { id: "rows", columns: [], data: [{ count: 1 }], numRows: 1 },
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
    });
    expect(harness.explorerState?.vizConfig.vizType).toBe("line");
    expect(getLastAssistantText()).toBe("Weekly cases over the whole period.");
  });

  it("falls back to table when a plain follow-up returns incompatible columns after a chart answer", async () => {
    await renderAppAt("/alpha/data-explorer");
    runQueryMock
      .mockResolvedValueOnce({
        result: {
          id: "weekly",
          columns: [
            { name: "week", dataType: "date" },
            { name: "cases", dataType: "bigint" },
          ],
          data: [{ week: "2024-01-01", cases: 12 }],
          numRows: 1,
        },
        didAutoLimit: false,
      })
      .mockResolvedValueOnce({
        result: {
          id: "duplicates",
          columns: [
            { name: "record_id", dataType: "varchar" },
            { name: "email", dataType: "varchar" },
          ],
          data: [{ record_id: "r-1", email: "dup@example.com" }],
          numRows: 1,
        },
        didAutoLimit: false,
      });

    let messageTurn = 0;
    apiPostMock.mockImplementation((request: { route?: string }) => {
      if (request.route !== "chat/:workspaceId/messages") {
        return Promise.resolve({ title: "Weekly cases" });
      }
      messageTurn += 1;
      if (messageTurn === 1) {
        return Promise.resolve(
          Model.make("ChatResponse", {
            assistantText: "Weekly cases as a line chart.",
            dashboardBlock: {
              kind: "DataViz",
              prompt: "Cases by week",
              sql: makeSqlFromDatasetId(DATASET_A_ID),
              vizType: "line",
            },
          }),
        );
      }
      return Promise.resolve(
        Model.make("ChatResponse", {
          assistantText: "Here are the duplicate records.",
          generatedSql: {
            sql: `SELECT "record_id", "email" FROM "${DATASET_A_ID}"`,
          },
        }),
      );
    });

    await sendChatMessage("Plot weekly cases as a line chart");
    await waitFor(() => {
      expect(harness.explorerState?.vizConfig.vizType).toBe("line");
      expect(harness.explorerState?.pendingChatViz).toBeUndefined();
    });

    await sendChatMessage("Which records are duplicates?");
    await waitFor(() => {
      expect(harness.explorerState?.vizConfig.vizType).toBe("table");
      expect(harness.explorerState?.pendingChatViz).toBeUndefined();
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
});
