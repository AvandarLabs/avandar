import { Model } from "@avandar/models";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";
import { describe, expect, it, vi } from "vitest";

vi.mock(
  "@sbfn/chat/PostChatMessages/runChatAttemptsWithEscalation/runChatAttemptsWithEscalation.ts",
  () => {
    return {
      runChatAttemptsWithEscalation: vi.fn().mockResolvedValue({
        parsed: {
          text: "",
          dashboardBlock: { kind: "HeadingBlock", text: "Totals" },
        },
        attemptCount: 1,
        usage: {},
      }),
    };
  },
);

describe("runChatTurn", () => {
  it("returns a dashboard block without server-authored prose", async () => {
    const { result } = await runChatTurn({
      messages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: "Add a heading",
        }),
      ],
      context: Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId: "dashboard-1",
      }),
      model: "test",
      retryContext: undefined,
      schema: {
        datasets: [],
        columns: [],
        concepts: [],
        conceptAttributes: [],
        conceptStatuses: [],
      },
      apiKey: "test",
      referer: "test",
    });
    expect(result.assistantText).toBe("");
    expect(result.dashboardBlock).toEqual({
      kind: "HeadingBlock",
      text: "Totals",
    });
  });
});
