import { describe, expect, it } from "vitest";
import { buildChatSessionTitleExcerpt } from "$/agent/chatTitle/buildChatSessionTitleExcerpt.ts";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage.ts";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken.ts";

const DATASET_ID = "11111111-1111-4111-8111-111111111111";
const OFFLINE_ANSWER = "[An answer from the offline model, not shown]";

/** Reads a line fully inside square brackets as written by the app. */
function _getTypedText(content: string): string | undefined {
  return content.startsWith("[") ? undefined : content;
}

describe("buildChatSessionTitleExcerpt", () => {
  it("quotes the last message the user typed, not an option they picked", () => {
    const excerpt = buildChatSessionTitleExcerpt({
      messages: [
        { role: "user", content: "¿Cuántos casos hay por barrio?" },
        { role: "assistant", content: "¿Qué periodo quieres ver?" },
        { role: "user", content: "[Clarification answer: 2026]" },
        { role: "assistant", content: "Hay 12 casos." },
      ],
      mask: (text) => {
        return text;
      },
      offlineAnswerText: OFFLINE_ANSWER,
      getTypedText: _getTypedText,
    });

    expect(excerpt).toBe(
      "user: ¿Cuántos casos hay por barrio?\nassistant: Hay 12 casos.",
    );
  });

  it("leaves out the user line when the user typed nothing", () => {
    const excerpt = buildChatSessionTitleExcerpt({
      messages: [
        { role: "user", content: "[Clarification answer: Volunteer]" },
        { role: "assistant", content: "Here is a draft." },
      ],
      mask: (text) => {
        return text;
      },
      offlineAnswerText: OFFLINE_ANSWER,
      getTypedText: _getTypedText,
    });

    expect(excerpt).toBe("assistant: Here is a draft.");
  });

  it("omits an excluded earlier user turn instead of falling back to it after a picked option", () => {
    const excerpt = buildChatSessionTitleExcerpt({
      messages: [
        {
          role: "user",
          content: "Why are women in rural areas poor?",
        },
        {
          role: "assistant",
          content: "(Message not sent.)",
          metadata: HostedUserMessage.toExcludedMetadata(),
        },
        { role: "user", content: "[Clarification answer: Volunteer]" },
        { role: "assistant", content: "Here is a draft." },
      ],
      mask: (text) => {
        return text;
      },
      offlineAnswerText: OFFLINE_ANSWER,
      getTypedText: _getTypedText,
    });

    expect(excerpt).toBe("assistant: Here is a draft.");
    expect(excerpt).not.toContain("rural");
  });

  it("names a mention by type and masks the user text", () => {
    const token = ChatMentionToken.buildToken({
      gadgetType: "dataset",
      gadgetId: DATASET_ID,
      subId: null,
    });
    const excerpt = buildChatSessionTitleExcerpt({
      messages: [
        { role: "user", content: `Cases for ${token} in Ada` },
        { role: "assistant", content: "42" },
      ],
      mask: (text) => {
        return text.replaceAll("Ada", "Name1");
      },
      offlineAnswerText: OFFLINE_ANSWER,
      getTypedText: _getTypedText,
    });
    expect(excerpt).toContain('@"dataset"');
    expect(excerpt).toContain("Name1");
    expect(excerpt).not.toContain(DATASET_ID);
    expect(excerpt).not.toContain("@{");
    expect(excerpt).not.toContain("Ada");
  });

  it("replaces an offline answer and drops tool-call sql", () => {
    const excerpt = buildChatSessionTitleExcerpt({
      messages: [
        { role: "user", content: "How many cases?" },
        {
          role: "assistant",
          content: [
            { type: "text", text: "The secret row is Ada." },
            {
              type: "tool-call",
              toolName: "run_query",
              args: { sql: "select name from patients" },
            },
          ],
          metadata: { custom: { isOfflineAnswer: true } },
        },
      ],
      mask: (text) => {
        return text;
      },
      offlineAnswerText: OFFLINE_ANSWER,
      getTypedText: _getTypedText,
    });
    expect(excerpt).toContain(OFFLINE_ANSWER);
    expect(excerpt).not.toContain("secret row");
    expect(excerpt).not.toContain("select name");
  });

  it("names an assistant mention by type and drops the gadget id", () => {
    const token = ChatMentionToken.buildToken({
      gadgetType: "dataset",
      gadgetId: DATASET_ID,
      subId: null,
    });
    const excerpt = buildChatSessionTitleExcerpt({
      messages: [
        { role: "user", content: "How many cases?" },
        { role: "assistant", content: `Counted on ${token}` },
      ],
      mask: (text) => {
        return text;
      },
      offlineAnswerText: OFFLINE_ANSWER,
      getTypedText: _getTypedText,
    });
    expect(excerpt).toContain('@"dataset"');
    expect(excerpt).not.toContain("@{");
    expect(excerpt).not.toContain(DATASET_ID);
  });

  it("reads the text a hosted model wrote, not the real values shown", () => {
    const excerpt = buildChatSessionTitleExcerpt({
      messages: [
        { role: "user", content: "How many visits?" },
        {
          role: "assistant",
          content: [{ type: "text", text: "Jane Doe has 2 visits." }],
          metadata: { custom: { hostedText: "<value 1> has 2 visits." } },
        },
      ],
      // A mask that does not know the value, as when the vault holds it
      // only for a reason that masks no bare words.
      mask: (text) => {
        return text;
      },
      offlineAnswerText: OFFLINE_ANSWER,
      getTypedText: _getTypedText,
    });
    expect(excerpt).toContain("assistant: <value 1> has 2 visits.");
    expect(excerpt).not.toContain("Jane Doe");
  });
});
