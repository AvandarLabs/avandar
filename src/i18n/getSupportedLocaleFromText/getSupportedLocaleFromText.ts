import { getLanguageDetectionFromText } from "@/i18n/getSupportedLocaleFromText/getLanguageDetectionFromText";
import type { SupportedLocale } from "@/i18n/locales";

/**
 * Gets the app language a text is written in, or undefined when the text is
 * too short to tell or is in a language the app has no translations for. It
 * prefers "not sure" to a guess, so callers need a fallback.
 *
 * Use it to pick a translation that matches something a person typed, for
 * example the sentence the chat adds below an answer.
 */
export function getSupportedLocaleFromText(
  text: string,
): SupportedLocale | undefined {
  const detection = getLanguageDetectionFromText(text);
  return detection.kind === "supported" ? detection.locale : undefined;
}
