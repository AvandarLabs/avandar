/** Tests Map terminal outcomes at turn end. */
import { describe, expect, it } from "vitest";
import { batchMessage } from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgentBatch.fixtures";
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
});
