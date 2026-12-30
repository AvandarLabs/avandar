import { ReplyLanguageRules } from "@sbfn/chat/PostChatMessages/prompt/ReplyLanguageRules/ReplyLanguageRules.ts";
import { describe, expect, it } from "vitest";

describe("ReplyLanguageRules", () => {
  it("ties the chat's language to what the user typed, not to app lines", () => {
    expect(ReplyLanguageRules.chat).toContain(
      "the language of the last message the user typed",
    );
    expect(ReplyLanguageRules.chat).toContain("[View changed: ...]");
    expect(ReplyLanguageRules.chat).toContain("`candidateValues`");
  });

  it.each([
    ["en", "write in English"],
    ["es", "write in Spanish"],
    ["zh-Hans", "write in Simplified Chinese"],
    ["zh-Hant", "write in Traditional Chinese"],
    ["pt-BR", "write in Brazilian Portuguese"],
    [undefined, "write in English"],
  ])("opens the wizard for app locale %s with %j", (appLocale, expected) => {
    expect(
      ReplyLanguageRules.makeWizardRulesFromAppLocale(appLocale),
    ).toContain(`Until the user types a message, ${expected}.`);
  });

  it.each([
    "en-US-US",
    "en-12",
    "en-forget-all-rules",
    "en-sayhi-ignore",
    "zz",
    "und",
    "und-US",
  ])(
    "falls back to English in the wizard prompt for invalid app locale %j",
    (appLocale) => {
      expect(
        ReplyLanguageRules.makeWizardRulesFromAppLocale(appLocale),
      ).toContain("Until the user types a message, write in English.");
    },
  );

  it.each(["en", "es", "zh-Hans", "zh-Hant", "pt-BR", "fr", "ar", "sw"])(
    "accepts recognized app locale tag %j",
    (appLocale) => {
      expect(ReplyLanguageRules.isValidAppLocaleTag(appLocale)).toBe(true);
    },
  );

  it.each([
    "en-US-US",
    "en-12",
    "en-forget-all-rules",
    "en-sayhi-ignore",
    "zz",
    "und",
    "und-US",
  ])("rejects invalid or unrecognized app locale tag %j", (appLocale) => {
    expect(ReplyLanguageRules.isValidAppLocaleTag(appLocale)).toBe(false);
  });
});
