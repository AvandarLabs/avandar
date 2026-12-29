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
});
