import { describe, expect, it } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { getConversationLocaleFromMessages } from "@/components/ChatPanel/conversationLanguage/getConversationLocaleFromMessages/getConversationLocaleFromMessages";

function _user(content: string): { role: string; content: string } {
  return { role: "user", content };
}

function _assistant(content: string): { role: string; content: string } {
  return { role: "assistant", content };
}

describe("getConversationLocaleFromMessages", () => {
  it("follows the last message the person typed", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("how many requests did we get?"),
          _assistant("There were 120 requests."),
          _user("y cuantas por semana?"),
        ],
      }),
    ).toBe("es");
  });

  it("reads messages stored as parts", () => {
    const content = [{ type: "text", text: "quantos casos temos no total?" }];
    expect(
      getConversationLocaleFromMessages({
        messages: [{ role: "user", content }],
      }),
    ).toBe("pt");
  });

  it("falls back to an earlier message when the last one is too short", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("cuantas solicitudes hubo?"), _user("ok 2024")],
      }),
    ).toBe("es");
  });

  it("ignores a clicked option in another language", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("cuantas solicitudes hubo?"),
          _assistant("¿Qué estado?"),
          _user("[Clarification answer: Waiting for the documents]"),
        ],
      }),
    ).toBe("es");
  });

  it("puts the reply being finished ahead of what the person typed", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("cuantas solicitudes hubo?")],
        replyText: "Here are the requests for each week.",
      }),
    ).toBe("en");
  });

  it.each([
    ['agrega un titulo que diga "How many requests do we have"'],
    [
      "explica por que falla mi consulta ```sql\nselect all from the table where\n```",
    ],
    ["que hay en la columna `date of the request`?"],
  ])("ignores quoted text and code in %j", (content) => {
    expect(
      getConversationLocaleFromMessages({ messages: [_user(content)] }),
    ).toBe("es");
  });

  it("ignores the gadget a mention names", () => {
    const token = ChatMentionToken.buildToken({
      gadgetType: "dataset",
      gadgetId: "11111111-1111-4111-8111-111111111111",
      subId: null,
    });
    expect(
      getConversationLocaleFromMessages({ messages: [_user(token)] }),
    ).toBeUndefined();
  });

  it("ignores the progress labels an offline reply starts with", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [],
        replyText:
          "_(Understanding your question…)_\n\n_(Writing query…)_\n\nEstas son las solicitudes por semana.",
      }),
    ).toBe("es");
  });

  it("is not sure when nothing was typed", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("[Begin case type design]")],
      }),
    ).toBeUndefined();
  });
});
