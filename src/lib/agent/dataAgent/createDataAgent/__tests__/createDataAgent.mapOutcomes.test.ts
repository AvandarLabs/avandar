/** Tests Map terminal outcomes at turn end. */
import { describe, expect, it, vi } from "vitest";
import { HOST } from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import {
  batchMessage,
  makeAgentWithScript,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgentBatch.fixtures";
import {
  getDataAgentReplyFailureFromMessages,
  getDataAgentReplyTextFromMessages,
} from "@/lib/agent/dataAgent/createDataAgent/dataAgentReplyHelpers";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";

const MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

describe("dataAgent Map terminal outcomes", () => {
  it("maps Map terminal outcomes to empty text and the matching failure", () => {
    const cases: Array<
      [
        string,
        boolean,
        "map_no_current" | "map_target_unavailable" | "map_network_error",
      ]
    > = [
      ["no_current", false, "map_no_current"],
      ["not_found", false, "map_target_unavailable"],
      ["unavailable", false, "map_target_unavailable"],
      ["network_error", true, "map_network_error"],
    ];

    cases.forEach(([outcome, isError, expectedFailure]) => {
      [undefined, "Added!"].forEach((narration) => {
        const state = createDataAgentRunState();
        const messages = [
          batchMessage({
            text: narration,
            calls: [
              {
                id: "call-map-1",
                name: "add_dashboard_block",
                arguments: {
                  dashboard: "current",
                  block: { kind: "Map", mapId: MAP_ID },
                  summary: "Added map.",
                },
              },
            ],
          }),
          {
            role: "toolResult" as const,
            toolCallId: "call-map-1",
            toolName: "add_dashboard_block",
            content: [{ type: "text" as const, text: outcome }],
            details: { outcome },
            isError,
            timestamp: 2,
          },
        ];

        expect(getDataAgentReplyTextFromMessages({ messages, state })).toBe("");
        expect(getDataAgentReplyFailureFromMessages({ messages, state })).toBe(
          expectedFailure,
        );
      });
    });
  });

  it("records a rename left out after a placed Map in the same batch", async () => {
    const renameDashboard = vi.fn();
    const { dataAgent, streamCalls } = makeAgentWithScript({
      promptId: "data-agent-v9",
      messages: [
        batchMessage({
          calls: [
            {
              id: "c-map",
              name: "add_dashboard_block",
              arguments: {
                dashboard: "current",
                block: { kind: "Map", mapId: MAP_ID },
                summary: "Added map.",
              },
            },
            {
              id: "c-rename",
              name: "rename_dashboard",
              arguments: { dashboard: "current", title: "Applications" },
            },
          ],
        }),
      ],
      host: {
        ...HOST,
        checkQuery: vi.fn(),
        addDashboardBlock: vi
          .fn()
          .mockResolvedValue({ kind: "added_to_editor" }),
        renameDashboard,
      },
    });

    const reply = await dataAgent.ask({ message: "Add Origins and rename" });

    expect(streamCalls).toHaveBeenCalledTimes(1);
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(reply.state.skippedDashboardAction).toBe("rename");
    expect(reply.state.dashboardAction).toEqual({
      kind: "insert",
      outcome: { kind: "added_to_editor" },
    });
  });
});
