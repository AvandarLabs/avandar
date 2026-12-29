import { describe, expect, it } from "vitest";
import { getDateGranularityFromValues } from "@/lib/ui/viz/axis/dateAxis/getDateGranularityFromValues/getDateGranularityFromValues";

describe("getDateGranularityFromValues", () => {
  it("is year when every date is January 1", () => {
    expect(getDateGranularityFromValues(["2024-01-01", "2026-01-01"])).toBe(
      "year",
    );
  });

  it("is month when every date is the first of a month", () => {
    expect(getDateGranularityFromValues(["2026-01-01", "2026-09-01"])).toBe(
      "month",
    );
  });

  it("is day when every date is at midnight", () => {
    expect(
      getDateGranularityFromValues([
        Date.UTC(2026, 8, 14),
        Date.UTC(2026, 8, 21),
      ]),
    ).toBe("day");
  });

  it("is time when any date has a time", () => {
    expect(
      getDateGranularityFromValues(["2026-09-21", "2026-09-21T14:30:00Z"]),
    ).toBe("time");
  });

  it("reads text without a zone by the time it states", () => {
    expect(
      getDateGranularityFromValues([
        "2026-09-14 00:00:00",
        "2026-09-21 00:00:00",
      ]),
    ).toBe("day");
  });

  it("ignores values that are not dates", () => {
    expect(
      getDateGranularityFromValues([null, "not a date", "2026-09-21"]),
    ).toBe("day");
  });

  it("is undefined when no value is a date", () => {
    expect(getDateGranularityFromValues([null, "12:30:00"])).toBeUndefined();
    expect(getDateGranularityFromValues([])).toBeUndefined();
  });
});
