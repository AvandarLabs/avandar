import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import {
  buildLanguageOptions,
  languageFromLocale,
} from "@/views/DataManagerApp/FindLocationsModal/languageOptions/languageOptionHelpers";

describe("languageFromLocale", () => {
  it("keeps only the language part of a locale", () => {
    expect(languageFromLocale("zh-Hant")).toBe("zh");
    expect(languageFromLocale("es")).toBe("es");
  });
});

describe("buildLanguageOptions", () => {
  it("offers each app language once, named in that language", () => {
    const options = buildLanguageOptions();

    expect(options.map(prop("value"))).toEqual([
      "en",
      "es",
      "pt",
      "fr",
      "sw",
      "ar",
      "zh",
    ]);
    expect(options).toContainEqual({ value: "es", label: "español" });
  });
});
