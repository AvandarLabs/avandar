// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { askConversationDataAgent } from "../dataAgentTurnHelpers";
import {
  createFakeConversation,
  createFakeReply,
  DEFAULT_CONVERSATION_KEY,
  makeConversationTurn,
} from "./dataAgentTurnHelpers.fixtures";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

async function _getShownText(options: {
  text: string;
  unreadLabelUse: DataAgentRunState["unreadLabelUse"];
}): Promise<string | undefined> {
  const reply = createFakeReply(options.text);
  const conversation = createFakeConversation(() => {
    return Promise.resolve({
      ...reply,
      state: { ...reply.state, unreadLabelUse: options.unreadLabelUse },
    });
  });
  const result = await askConversationDataAgent({
    conversations: new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
    turn: makeConversationTurn("Who has the most open?"),
    createConversation: () => {
      return conversation;
    },
  });
  const [part] = result.content ?? [];
  return part?.type === "text" ? part.text : undefined;
}

describe("a reply whose query uses labels the app could not read", () => {
  it("ends with one sentence naming them for each column", async () => {
    const text = await _getShownText({
      text: "Quispe has the most.",
      unreadLabelUse: [
        { columnName: "Estado", labels: ["Recibida", "En revisión"] },
        { columnName: "Tipo", labels: ["Queja"] },
      ],
    });

    expect(text).toBe(
      "Quispe has the most.\n\nThis answer uses these values of Estado: Recibida, En revisión.\n\nThis answer uses these values of Tipo: Queja.",
    );
  });

  it("shows only the reply when the app read every filter", async () => {
    const text = await _getShownText({
      text: "Quispe has the most.",
      unreadLabelUse: undefined,
    });

    expect(text).toBe("Quispe has the most.");
  });

  it("shows the assumption when the model returns no reply text", async () => {
    const text = await _getShownText({
      text: "",
      unreadLabelUse: [{ columnName: "Estado", labels: ["Recibida"] }],
    });

    expect(text).toBe("This answer uses these values of Estado: Recibida.");
  });

  it("keeps an empty reply empty when there are no unread filters", async () => {
    const text = await _getShownText({ text: "", unreadLabelUse: undefined });

    expect(text).toBe("");
  });
});
