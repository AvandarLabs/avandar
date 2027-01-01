import { setupI18n } from "@lingui/core";
import { describe, expect, it } from "vitest";
import { formatLastEdited } from "./formatLastEdited";

describe("formatLastEdited", () => {
  const i18n = setupI18n({ locale: "en", messages: { en: {} } });
  const now = new Date(2026, 2, 18, 10);
  it("uses local calendar days, includes older years, and handles bad dates", () => {
    expect(
      formatLastEdited({
        value: new Date(2026, 2, 18, 0, 1).toISOString(),
        i18n,
        now,
      }),
    ).toBe("Today");
    expect(
      formatLastEdited({
        value: new Date(2026, 2, 17, 23, 59).toISOString(),
        i18n,
        now,
      }),
    ).toBe("Yesterday");
    expect(
      formatLastEdited({
        value: new Date(2026, 2, 2).toISOString(),
        i18n,
        now,
      }),
    ).toBe("Mar 2");
    expect(
      formatLastEdited({
        value: new Date(2025, 2, 2).toISOString(),
        i18n,
        now,
      }),
    ).toBe("Mar 2, 2025");
    expect(formatLastEdited({ value: "broken", i18n, now })).toBe("recently");
  });
});
