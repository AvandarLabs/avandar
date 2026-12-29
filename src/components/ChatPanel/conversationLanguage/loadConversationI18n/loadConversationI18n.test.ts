import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadConversationI18n } from "@/components/ChatPanel/conversationLanguage/loadConversationI18n/loadConversationI18n";
import { activateLocale, i18n, loadLocaleI18n } from "@/i18n/i18n";
import { Logger } from "@/utils/Logger";

vi.mock("@/i18n/i18n", async (importOriginal) => {
  const original = await importOriginal<{
    loadLocaleI18n: typeof loadLocaleI18n;
  }>();
  return { ...original, loadLocaleI18n: vi.fn(original.loadLocaleI18n) };
});

describe("loadConversationI18n", () => {
  beforeEach(async () => {
    vi.mocked(loadLocaleI18n).mockClear();
    await activateLocale("en");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads the conversation's language and leaves the app's alone", async () => {
    const conversationI18n = await loadConversationI18n("es");
    expect(conversationI18n.locale).toBe("es");
    expect(i18n.locale).toBe("en");
  });

  it("loads English for an English conversation in a Spanish app", async () => {
    await activateLocale("es");
    const conversationI18n = await loadConversationI18n("en");
    expect(conversationI18n.locale).toBe("en");
  });

  it.each([
    ["the conversation is in the app's language", "en" as const],
    ["the conversation's language is unclear", undefined],
  ])("uses the app's own instance when %s", async (_reason, locale) => {
    await expect(loadConversationI18n(locale)).resolves.toBe(i18n);
    expect(loadLocaleI18n).not.toHaveBeenCalled();
  });

  it("logs a failed load and uses the app's language", async () => {
    const failure = new Error("offline");
    vi.mocked(loadLocaleI18n).mockRejectedValueOnce(failure);
    const logError = vi.spyOn(Logger, "error").mockImplementation(() => {
      return undefined;
    });

    await expect(loadConversationI18n("es")).resolves.toBe(i18n);
    expect(logError).toHaveBeenCalledWith(failure, expect.anything());
  });
});
