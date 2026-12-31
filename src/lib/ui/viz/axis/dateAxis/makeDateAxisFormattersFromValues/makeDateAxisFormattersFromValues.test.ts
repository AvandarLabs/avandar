import { describe, expect, it, vi } from "vitest";
import { makeDateAxisFormattersFromValues } from "@/lib/ui/viz/axis/dateAxis/makeDateAxisFormattersFromValues/makeDateAxisFormattersFromValues";

/** `Intl` separates the time from AM or PM with a narrow no-break space. */
function _normalizeSpaces(text: string | undefined): string | undefined {
  return text?.replaceAll("\u202F", " ");
}

function _formatFirst({
  values,
  locale = "en",
}: {
  values: readonly unknown[];
  locale?: string;
}): { tick: string | undefined; tooltip: string | undefined } {
  const formatters = makeDateAxisFormattersFromValues({ values, locale });
  return {
    tick: _normalizeSpaces(formatters?.formatTick(values[0])),
    tooltip: _normalizeSpaces(formatters?.formatTooltip(values[0])),
  };
}

const YEARS = ["2026-01-01", "2024-01-01"];
const MONTHS = ["2026-09-01", "2026-10-01"];
const DAYS = ["2026-09-21", "2026-09-28"];
const TIMES = ["2026-09-21T14:30:00Z", "2026-09-22T09:00:00Z"];

describe("makeDateAxisFormattersFromValues: ticks", () => {
  it.each([
    ["en", YEARS, "2026"],
    ["en", MONTHS, "Sep 2026"],
    ["en", DAYS, "Sep 21"],
    ["en", TIMES, "Sep 21, 2:30 PM"],
    ["es", YEARS, "2026"],
    ["es", MONTHS, "sept 2026"],
    ["es", DAYS, "21 sept"],
    ["es", TIMES, "21 sept, 14:30"],
  ])("labels in %s from %j read %s", (locale, values, expected) => {
    expect(_formatFirst({ values, locale }).tick).toBe(expected);
  });

  it("adds the year to days that span more than one year", () => {
    expect(_formatFirst({ values: ["2026-12-28", "2027-01-04"] }).tick).toBe(
      "Dec 28, 2026",
    );
  });

  it("shows the full date when there is only one", () => {
    expect(_formatFirst({ values: ["2026-01-01", "2026-01-01"] }).tick).toBe(
      "Jan 1, 2026",
    );
    expect(_formatFirst({ values: ["2026-09-21T14:30:00Z"] }).tick).toBe(
      "Sep 21, 2026, 2:30 PM",
    );
  });

  it("keeps the original text of a value that is not a date", () => {
    const formatters = makeDateAxisFormattersFromValues({
      values: [...DAYS, "unknown"],
      locale: "en",
    });
    expect(formatters?.formatTick("unknown")).toBe("unknown");
    expect(formatters?.formatTick(null)).toBe("");
    expect(formatters?.formatTick("2026-09-21")).toBe("Sep 21");
  });

  it("is undefined when no value is a date", () => {
    expect(
      makeDateAxisFormattersFromValues({ values: ["12:30:00"], locale: "en" }),
    ).toBeUndefined();
  });
});

describe("makeDateAxisFormattersFromValues: tooltips", () => {
  it.each([
    [YEARS, "Jan 1, 2026"],
    [MONTHS, "Sep 1, 2026"],
    [DAYS, "Sep 21, 2026"],
    [TIMES, "Sep 21, 2026, 2:30 PM"],
  ])("labels from %j read %s", (values, expected) => {
    expect(_formatFirst({ values }).tooltip).toBe(expected);
  });

  it("shows seconds when any value has them", () => {
    expect(
      _formatFirst({
        values: ["2026-09-21T14:30:00Z", "2026-09-21T14:30:05Z"],
      }).tooltip,
    ).toBe("Sep 21, 2026, 2:30:00 PM");
  });
});

describe("makeDateAxisFormattersFromValues: west of UTC", () => {
  it("shows the stored day and time", () => {
    vi.stubEnv("TZ", "America/New_York");
    try {
      const midnight = Date.UTC(2026, 8, 21);
      expect(new Date(midnight).getDate()).toBe(20);
      expect(
        _formatFirst({ values: [midnight, Date.UTC(2026, 8, 28)] }).tick,
      ).toBe("Sep 21");
      expect(
        _formatFirst({ values: ["2026-09-21 23:15:00", "2026-09-22 08:00:00"] })
          .tick,
      ).toBe("Sep 21, 11:15 PM");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
