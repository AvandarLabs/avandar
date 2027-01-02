import { COUNTRY_CODES } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryCodes";
import type { SelectOption } from "@avandar/ui";

function _createCountryNamer(
  language: string,
): (countryCode: string) => string {
  const displayNames = new Intl.DisplayNames([language], { type: "region" });
  return (countryCode) => {
    const regionCode = countryCode.toUpperCase();
    return displayNames.of(regionCode) ?? regionCode;
  };
}

/**
 * A country's name in `language`, for example "Perú" for `pe` in Spanish.
 * Falls back to the upper-case code when the browser has no name for it.
 */
export function getCountryNameFromCodeAndLanguage(options: {
  countryCode: string;
  language: string;
}): string {
  return _createCountryNamer(options.language)(options.countryCode);
}

/** Country choices for a select, named in `language` and sorted by name. */
export function makeCountryOptionsFromLanguage(
  language: string,
): Array<SelectOption<string>> {
  const nameCountry = _createCountryNamer(language);
  const collator = new Intl.Collator(language);
  return COUNTRY_CODES.map((countryCode) => {
    return { value: countryCode, label: nameCountry(countryCode) };
  }).toSorted((first, second) => {
    return collator.compare(first.label, second.label);
  });
}
