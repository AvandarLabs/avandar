import { SUPPORTED_LOCALES } from "@/i18n/locales";
import type { SelectOption } from "@avandar/ui";

/** The two-letter language of a locale, for example `zh` for `zh-Hans`. */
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
 * Language choices for matching addresses, one per app language, each named
 * in its own language so a reader can find theirs.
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
