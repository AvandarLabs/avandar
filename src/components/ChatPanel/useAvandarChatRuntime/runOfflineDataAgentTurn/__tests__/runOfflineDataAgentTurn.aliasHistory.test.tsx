import "./runOfflineDataAgentTurn.setup";
import { Model } from "@avandar/models";
import { propEq } from "@avandar/utils";
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import { makeDataAgentTurn } from "../../runDataAgentTurn/__tests__/runDataAgentTurn.fixtures";
import { runOfflineDataAgentTurn } from "../runOfflineDataAgentTurn";
import {
  askMock,
  createOfflineDataAgentMock,
  getAllDatasetsMock,
  readAgentPageContextMock,
} from "./runOfflineDataAgentTurn.fixtures";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      canEditDashboard: async () => {
        return true;
      },
      loadWorkspaceDashboardCandidates: async () => {
        return [{ id: "literal-dashboard", name: "[dashboard 1]" }];
      },
    },
  };
});
vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});
afterEach(() => {
  vi.clearAllMocks();
});

describe("offline alias-shaped dashboard literals through the actual runner", () => {
  it.each([false, true])(
    "preserves the typed question and resolves the literal dashboard on a cold resumed=%s turn",
    async (resumed) => {
      const question = 'Add a heading to "[dashboard 1]"';
      const turn = makeDataAgentTurn(
        `offline-literal-${crypto.randomUUID()}`,
        resumed ? ["Inspect [dashboard 1]", "Done", question] : question,
      );
      getAllDatasetsMock.mockResolvedValue([]);
      readAgentPageContextMock.mockResolvedValue({
        app: "dashboard",
        dashboard: {
          id: "literal-dashboard",
          name: "[dashboard 1]",
          tiles: [],
        },
      });
      createOfflineDataAgentMock.mockImplementation(() => {
        return {
          agent: { abort: vi.fn(), state: { messages: [] } },
          ask: askMock,
        };
      });
      let outcome: unknown;
      askMock.mockImplementation(async () => {
        const host = createOfflineDataAgentMock.mock.calls.at(-1)![0]
          .host as DataAgentHost;
        const state = createDataAgentRunState();
        const tool = createAddDashboardBlockTool({
          context: createPartialDoubleForTest<QueryToolContext>({
            host,
            state,
          }),
        });
        outcome = (
          await tool.execute("literal", {
            dashboard: "[dashboard 1]",
            block: { kind: "HeadingBlock", text: "Notes" },
            summary: "Add notes",
          })
        ).details.outcome;
        return { text: "Done", state };
      });
      const result = await runOfflineDataAgentTurn(turn, {
        pathname: "/acme/dashboard",
        chatPageContext: Model.make("ChatPageContext", { app: "other" }),
        dashboardEditorState: {} as never,
      });
      expect(askMock.mock.calls.at(-1)?.[0].message).toContain(question);
      expect(askMock.mock.calls.at(-1)?.[0].message).not.toContain(
        "[earlier dashboard]",
      );
      expect(outcome).toBe("card_shown");
      expect(result.content?.filter(propEq("type", "data"))).toEqual([
        expect.objectContaining({
          data: expect.objectContaining({
            candidates: [{ id: "literal-dashboard", name: "[dashboard 1]" }],
          }),
        }),
      ]);
    },
  );
});
