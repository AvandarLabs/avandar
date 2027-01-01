import { describe, expect, it } from "vitest";
import {
  buildLanguageOptions,
  languageFromLocale,
} from "@/views/DataManagerApp/FindLocationsModal/languageOptions/languageOptions";

describe("languageFromLocale", () => {
  it("keeps only the language part of a locale", () => {
    expect(languageFromLocale("zh-Hant")).toBe("zh");
    expect(languageFromLocale("es")).toBe("es");
  });
});

describe("buildLanguageOptions", () => {
  it("offers each app language once, named in that language", () => {
    const options = buildLanguageOptions();

    expect(
      options.map((option) => {
        return option.value;
      }),
    ).toEqual(["en", "es", "pt", "fr", "sw", "ar", "zh"]);
    expect(options).toContainEqual({ value: "es", label: "español" });
  });
});
