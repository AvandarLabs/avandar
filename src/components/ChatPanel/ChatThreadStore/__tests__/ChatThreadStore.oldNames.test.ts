// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { AgentDataPageBlock } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";

const PAGE_ID = "a1b2c3d4-e5f6-4711-8abc-def012345678";

afterEach(() => {
  window.localStorage.clear();
});

describe("ChatThreadStore, a thread from an older version", () => {
  it("still shows its mentions and its cards", () => {
    window.localStorage.setItem(
      "ava.chat.thread.ws-1.user-1",
      JSON.stringify({
        messages: [
          { role: "user", content: `What is in @{dashboard:${PAGE_ID}}?` },
          {
            role: "assistant",
            content: [
              {
                type: "data",
                name: "agent-dashboard-block",
                data: {
                  version: 1,
                  cardId: "card-1",
                  block: { kind: "HeadingBlock", text: "Results", level: 2 },
                  candidates: [{ id: PAGE_ID, name: "Sales dashboard" }],
                },
              },
            ],
          },
        ],
      }),
    );

    const [question, answer] = ChatThreadStore.read({
      workspaceId: "ws-1",
      userId: "user-1",
    });

    expect(ChatMentionToken.refsFromText(String(question?.content))).toEqual([
      { gadgetType: "data_page", gadgetId: PAGE_ID, subId: null },
    ]);
    expect(answer?.content).toMatchObject([
      {
        name: AgentDataPageBlock.PART_NAME,
        data: { candidates: [{ name: "Sales dashboard" }] },
      },
    ]);
  });
});
