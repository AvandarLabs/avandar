import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import {
  CHAT_TITLE_PROMPT_ID,
  CHAT_TITLE_PROMPT_IDS,
  buildChatTitleMessages,
  isChatTitlePromptId,
  parseChatTitleReply,
} from "$/agent/chatTitle/chatTitlePrompt.ts";

describe("chatTitlePrompt", () => {
  it("serves the current and the earlier prompt and rejects any other id", () => {
    expect(isChatTitlePromptId(CHAT_TITLE_PROMPT_ID)).toBe(true);
    expect(isChatTitlePromptId("chat-title-v1")).toBe(true);
    expect(isChatTitlePromptId("data-agent-v3")).toBe(false);
  });

  it("asks v1 for the requested locale and v2 for the user's language", () => {
    const [v1, v2] = CHAT_TITLE_PROMPT_IDS.map((promptId) => {
      return buildChatTitleMessages({
        excerpt: "user: ¿Cuántos casos hay?\nassistant: 42",
        locale: "en",
        placeholder: "New chat",
        promptId,
      }).map(prop("content"));
    });

    expect(v1?.[0]).toContain("noun phrase in the requested locale.");
    expect(v1?.[1]).toMatch(/^Locale: en\n/);
    expect(v2?.[0]).toContain("in the language the user line");
    expect(v2?.[1]).toMatch(/^Fallback locale: en\n/);
  });

  it("keeps the full v1 messages including the placeholder and excerpt", () => {
    expect(
      buildChatTitleMessages({
        excerpt: "user: How many cases?\nassistant: 42",
        locale: "es",
        placeholder: "Nuevo chat",
        promptId: "chat-title-v1",
      }),
    ).toEqual([
      {
        role: "system",
        content:
          "You name one chat for a tab. Reply with a short noun phrase in the requested locale. No quotes, no period, and no explanation. If the excerpt has no topic, reply with the placeholder exactly as it is written.",
      },
      {
        role: "user",
        content:
          "Locale: es\nPlaceholder: Nuevo chat\nExcerpt:\nuser: How many cases?\nassistant: 42",
      },
    ]);
  });

  it("gives v2 the excerpt and fallback locale without the app's placeholder", () => {
    const [system, user] = buildChatTitleMessages({
      excerpt: "user: Hi\nassistant: Hello!",
      locale: "en",
      placeholder: "Nuevo chat",
      promptId: CHAT_TITLE_PROMPT_ID,
    }).map(prop("content"));

    expect(system).toMatch(
      /If the excerpt has no topic, reply with nothing\.$/u,
    );
    expect(user).toBe(
      "Fallback locale: en\nExcerpt:\nuser: Hi\nassistant: Hello!",
    );
  });

  it("rejects an empty reply, the placeholder, and keeps the model's words", () => {
    expect(parseChatTitleReply("  ", "New chat")).toBeUndefined();
    expect(parseChatTitleReply("New chat", "New chat")).toBeUndefined();
    expect(parseChatTitleReply('"Case counts"', "New chat")).toBe(
      "Case counts",
    );
  });
});
