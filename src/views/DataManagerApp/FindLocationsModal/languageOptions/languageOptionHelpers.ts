import { SUPPORTED_LOCALES } from "@/i18n/locales";
import type { SelectOption } from "@avandar/ui";

/**
 * Gets the language code from a locale.
 * `makeInitialDraftFromChoicesAndSettings` uses it to default the address
 * language, and `LANGUAGE_CODES` builds the choices.
 */
export function languageFromLocale(locale: string): string {
  return locale.split("-")[0]?.toLowerCase() ?? locale;
}

/** The app's languages as two-letter codes, without repeats. */
const LANGUAGE_CODES: readonly string[] = [
  ...new Set(
    SUPPORTED_LOCALES.map((locale) => {
      return languageFromLocale(locale);
    }),
  ),
];

/**
 * Gives `LanguageField` the address-matching languages, each named in its
 * own language so a person can find theirs.
 */
export function buildLanguageOptions(): Array<SelectOption<string>> {
  return LANGUAGE_CODES.map((languageCode) => {
    const displayNames = new Intl.DisplayNames([languageCode], {
      type: "language",
    });
    return {
      value: languageCode,
      label: displayNames.of(languageCode) ?? languageCode,
    };
  });
}
