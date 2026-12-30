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

  it("keeps English when a custom clarification answer is a city name", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("How many cases do we have in each city?"),
          _user("[Clarification answer: (custom answer: Los Angeles)]"),
        ],
      }),
    ).toBe("en");
  });

  it("falls back to the app language when the user switches to German", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("¿Cuántos casos hay?"),
          _user("wie viele Anträge haben wir?"),
        ],
      }),
    ).toBeUndefined();
  });

  it("falls back to the app language when the user switches to Japanese", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("¿Cuántos casos hay?"),
          _user("週に何件の申請がありましたか?"),
        ],
      }),
    ).toBeUndefined();
  });

  it("falls back to the app language when the user switches to Russian", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("¿Cuántos casos hay?"),
          _user("сколько заявок за неделю?"),
        ],
      }),
    ).toBeUndefined();
  });

  it("keeps Spanish when a short ambiguous token follows a Spanish question", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("cuantas solicitudes hubo?"), _user("ER")],
      }),
    ).toBe("es");
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("cuantas solicitudes hubo?"), _user("Dan")],
      }),
    ).toBe("es");
  });

  it("keeps the thread's Chinese variant when a neutral Han follow-up arrives", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("我们每周收到多少申请?"), _user("每月")],
      }),
    ).toBe("zh-Hans");
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("我們每週收到多少申請?"), _user("每月")],
      }),
    ).toBe("zh-Hant");
  });

  it("keeps Spanish when an Arabic-Indic year follows a Spanish question", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("cuantas solicitudes hubo?"), _user("٢٠٢٤")],
      }),
    ).toBe("es");
  });

  it.each([
    ["Show me the records for '中国'."],
    ["How many cases were opened in 'الرياض'?"],
    ["Show me '北京市朝阳区建国门外大街'."],
    ["Show me 'الرياض في المملكة العربية السعودية'."],
    ["Show me 'cuantas solicitudes nos llegaron cada semana'."],
    ["Show me 'O''Brien' and '北京市朝阳区建国门外大街'."],
    ["Show me ‘北京市朝阳区建国门外大街’."],
    ["Show me 'l'été' and '北京市朝阳区建国门外大街'."],
  ])("ignores straight and curly single-quoted values in %j", (content) => {
    expect(
      getConversationLocaleFromMessages({ messages: [_user(content)] }),
    ).toBe("en");
  });

  it("preserves contractions and elisions when stripping single quotes", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("j'ai besoin d'un résumé")],
      }),
    ).toBe("fr");
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("don't show what's in the table")],
      }),
    ).toBe("en");
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("show patients' records and doctors' notes")],
      }),
    ).toBe("en");
  });

  it("keeps English when a custom clarification answer lists multiple place names", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("How many cases do we have in each city?"),
          _user(
            "[Clarification answer: (custom answer: Los Angeles, Las Vegas)]",
          ),
        ],
      }),
    ).toBe("en");
  });

  it("keeps English for follow-ups containing per, non, die or ER", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("How many visits did we have last year?"),
          _user("visits per patient per month"),
        ],
      }),
    ).toBe("en");
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("How many visits did we have last year?"),
          _user("ER visits per month"),
        ],
      }),
    ).toBe("en");
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("How many visits did we have last year?"),
          _user("non-emergency visits per week"),
        ],
      }),
    ).toBe("en");
  });

  it("falls back to the app language when Russian prose includes a short Chinese or Arabic name", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("¿Cuántos casos hay?"),
          _user("Сколько заказов из 北京 за месяц?"),
        ],
      }),
    ).toBeUndefined();
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("¿Cuántos casos hay?"),
          _user("Сколько заказов из 中国 за месяц?"),
        ],
      }),
    ).toBeUndefined();
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("¿Cuántos casos hay?"),
          _user("Сколько раз أحمد приходил за месяц?"),
        ],
      }),
    ).toBeUndefined();
  });

  it("stops thread fallback when a French chat switches to Italian or German using shared words", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("Combien de dossiers avons-nous reçus cette semaine ?"),
          _user("Mostrami i dati per mese e per regione"),
        ],
      }),
    ).toBeUndefined();
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("Combien de dossiers avons-nous reçus cette semaine ?"),
          _user("Vergleiche die Kosten in Berlin und die Kosten in Hamburg"),
        ],
      }),
    ).toBeUndefined();
  });

  it("keeps French when the user replies Non, plus court.", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("Combien de dossiers avons-nous reçus cette semaine ?"),
          _user("Non, plus court."),
        ],
      }),
    ).toBe("fr");
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("Combien de dossiers avons-nous reçus cette semaine ?"),
          _user("Non, plus détaillé."),
        ],
      }),
    ).toBe("fr");
  });

  it("keeps English for lowercase er follow-ups", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("How many cases do we have in each city?"),
          _user("er visits per month"),
        ],
      }),
    ).toBe("en");
    expect(
      getConversationLocaleFromMessages({
        messages: [
          _user("How many cases do we have in each city?"),
          _user("avg er visits per day"),
        ],
      }),
    ).toBe("en");
  });

  it("switches to English for Can I and Do I questions after a Spanish turn", () => {
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("¿Cuántos casos hay?"), _user("Can I export cases?")],
      }),
    ).toBe("en");
    expect(
      getConversationLocaleFromMessages({
        messages: [_user("¿Cuántos casos hay?"), _user("Do I need consent?")],
      }),
    ).toBe("en");
  });
});
