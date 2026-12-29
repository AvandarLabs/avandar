import { msg } from "@lingui/core/macro";
import { describe, expect, it } from "vitest";
import { activateLocale, i18n, loadLocaleI18n } from "@/i18n/i18n";

describe("loadLocaleI18n", () => {
  it("translates into the given language and leaves the app's alone", async () => {
    await activateLocale("en");

    const spanish = await loadLocaleI18n("es");

    const sentence = msg`I ran the query, but it failed.`;
    expect(spanish.locale).toBe("es");
    expect(spanish._(sentence)).toBe("Ejecuté la consulta, pero falló.");
    expect(i18n.locale).toBe("en");
    expect(i18n._(sentence)).toBe("I ran the query, but it failed.");
  });
});
