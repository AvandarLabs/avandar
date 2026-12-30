import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getOfflineLanguageInstructionFromMessages } from "@/components/ChatPanel/conversationLanguage/getOfflineLanguageInstructionFromMessages/getOfflineLanguageInstructionFromMessages";
import { activateLocale } from "@/i18n/i18n";

function _instruction(content: string): string | undefined {
  return getOfflineLanguageInstructionFromMessages([{ role: "user", content }]);
}

describe("getOfflineLanguageInstructionFromMessages", () => {
  beforeEach(async () => {
    await activateLocale("en");
  });

  afterEach(async () => {
    await activateLocale("en");
  });

  it("names the conversation's language", () => {
    const instruction = _instruction("cuantas solicitudes hubo?");
    expect(instruction).toContain("in Spanish.");
    expect(instruction).toContain("column names");
  });

  it("adds nothing to an English conversation, whatever the app's language", async () => {
    await activateLocale("es");
    expect(_instruction("how many requests were there?")).toBeUndefined();
  });

  it("adds nothing when the language is unclear and the app is in English", () => {
    expect(_instruction("ok")).toBeUndefined();
  });

  it("falls back to the app's language by name when the language is unclear", async () => {
    await activateLocale("fr");
    const instruction = _instruction("wie viele Anträge haben wir?");
    expect(instruction).toContain("the language of the user's question");
    expect(instruction).toContain("in French if that is unclear");
  });

  it("drops the Spanish instruction when the user switches to German", () => {
    expect(
      getOfflineLanguageInstructionFromMessages([
        { role: "user", content: "¿Cuántos casos hay?" },
        { role: "user", content: "wie viele Anträge haben wir?" },
      ]),
    ).toBeUndefined();
  });

  it("drops the Spanish instruction when the user switches to Japanese", () => {
    expect(
      getOfflineLanguageInstructionFromMessages([
        { role: "user", content: "¿Cuántos casos hay?" },
        { role: "user", content: "週に何件の申請がありましたか?" },
      ]),
    ).toBeUndefined();
  });

  it("keeps the Spanish instruction when the follow-up is inconclusive", () => {
    expect(
      getOfflineLanguageInstructionFromMessages([
        { role: "user", content: "¿Cuántos casos hay?" },
        { role: "user", content: "ok 2024" },
      ]),
    ).toContain("in Spanish.");
  });

  it("adds no non-English instruction for English questions with single-quoted foreign values", () => {
    expect(_instruction("Show me the records for '中国'.")).toBeUndefined();
    expect(
      _instruction("How many cases were opened in 'الرياض'?"),
    ).toBeUndefined();
    expect(_instruction("Show me '北京市朝阳区建国门外大街'.")).toBeUndefined();
  });

  it("drops the Spanish instruction when Russian prose includes a short Chinese or Arabic name", () => {
    expect(
      getOfflineLanguageInstructionFromMessages([
        { role: "user", content: "¿Cuántos casos hay?" },
        { role: "user", content: "Сколько заказов из 北京 за месяц?" },
      ]),
    ).toBeUndefined();
    expect(
      getOfflineLanguageInstructionFromMessages([
        { role: "user", content: "¿Cuántos casos hay?" },
        { role: "user", content: "Сколько заказов из 中国 за месяц?" },
      ]),
    ).toBeUndefined();
    expect(
      getOfflineLanguageInstructionFromMessages([
        { role: "user", content: "¿Cuántos casos hay?" },
        { role: "user", content: "Сколько раз أحمد приходил за месяц?" },
      ]),
    ).toBeUndefined();
  });

  it("keeps the Spanish app fallback instruction when a French thread switches to Italian or German", async () => {
    await activateLocale("es");
    const italianInstruction = getOfflineLanguageInstructionFromMessages([
      {
        role: "user",
        content: "Combien de dossiers avons-nous reçus cette semaine ?",
      },
      { role: "user", content: "Mostrami i dati per mese e per regione" },
    ]);
    expect(italianInstruction).toContain("the language of the user's question");
    expect(italianInstruction).toContain("in Spanish if that is unclear");

    const germanInstruction = getOfflineLanguageInstructionFromMessages([
      {
        role: "user",
        content: "Combien de dossiers avons-nous reçus cette semaine ?",
      },
      {
        role: "user",
        content: "Vergleiche die Kosten in Berlin und die Kosten in Hamburg",
      },
    ]);
    expect(germanInstruction).toContain("the language of the user's question");
    expect(germanInstruction).toContain("in Spanish if that is unclear");
  });

  it("keeps the French instruction when a French thread follows up with Non, plus court.", async () => {
    await activateLocale("fr");
    const instruction = getOfflineLanguageInstructionFromMessages([
      {
        role: "user",
        content: "Combien de dossiers avons-nous reçus cette semaine ?",
      },
      { role: "user", content: "Non, plus court." },
    ]);
    expect(instruction).toContain("in French.");
  });
});
