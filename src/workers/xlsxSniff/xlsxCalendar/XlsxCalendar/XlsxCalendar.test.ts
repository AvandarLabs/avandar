import { describe, expect, it } from "vitest";
import { XlsxCalendar } from "./XlsxCalendar";

describe("XlsxCalendar.makeXlsxCalendarStringsFromSerial", () => {
  it("preserves both calendars and carries milliseconds", () => {
    const decode = (value: number) => {
      return XlsxCalendar.makeXlsxCalendarStringsFromSerial({
        value,
        date1904: false,
      });
    };
    expect(
      [1, 59, 60, 61].map((value) => {
        return decode(value)?.date;
      }),
    ).toEqual(["1900-01-01", "1900-02-28", undefined, "1900-03-01"]);
    expect(
      [0, 60].map((value) => {
        return XlsxCalendar.makeXlsxCalendarStringsFromSerial({
          value,
          date1904: true,
        })?.date;
      }),
    ).toEqual(["1904-01-01", "1904-03-01"]);
    expect(decode(46352.537541331018)?.timestamp).toBe(
      "2026-11-26 12:54:03.571",
    );
    expect(decode(46027.999999999)?.timestamp).toBe("2026-01-06 00:00:00.000");
    expect(decode(46027)?.timestamp).toBe("2026-01-05 00:00:00.000");
    expect(decode(59.999999999)).toBeUndefined();
    expect(decode(0)).toBeUndefined();
    expect(decode(-1)).toBeUndefined();
    expect(decode(1e10)).toBeUndefined();
  });
});

describe("XlsxCalendar.getXlsxFormatKindFromFormat", () => {
  it.each([
    ["General", "general"],
    ["", "measure"],
    ["\\$General", "measure"],
    ["General_;", "measure"],
    ["yyyy-mm-dd", "calendar"],
    ["yyyy-mm-dd hh:mm", "datetime"],
    ["hh:mm", "clock"],
    ["[h]:mm", "clock"],
    ['0.00 "days"', "measure"],
    ["0.00%", "measure"],
    ["$#,##0.00", "measure"],
    ["[$-409]mmm d, yyyy", "calendar"],
    ["mm:ss", "clock"],
    ["h:mm AM/PM", "clock"],
    ["[Red]0.00", "measure"],
  ])("classifies %s as %s", (format, expected) => {
    expect(XlsxCalendar.getXlsxFormatKindFromFormat({ format })).toBe(expected);
  });
});

describe("active formats", () => {
  it("uses the active numeric section and elapsed-minute tokens", () => {
    expect(
      XlsxCalendar.getXlsxFormatKindFromFormat({
        format: "General;;",
        value: 0,
      }),
    ).toBe("measure");
    expect(XlsxCalendar.getXlsxFormatKindFromFormat({ format: "[m]" })).toBe(
      "clock",
    );
    expect(XlsxCalendar.getXlsxFormatKindFromFormat({ format: "[mm].0" })).toBe(
      "clock",
    );
    expect(
      XlsxCalendar.getXlsxFormatKindFromFormat({
        format: "[>100]yyyy-mm-dd;0.0",
        value: 2.5,
      }),
    ).toBe("measure");
    expect(
      XlsxCalendar.getXlsxFormatKindFromFormat({
        format: "[>100]yyyy-mm-dd;0.0",
        value: 101,
      }),
    ).toBe("calendar");
  });
});

it.each(["yyyy_", "yyyy*", "yyyy\\", 'yyyy"'])(
  "treats malformed trailing format syntax conservatively (%s)",
  (format) => {
    expect(XlsxCalendar.getXlsxFormatKindFromFormat({ format })).toBe(
      "measure",
    );
  },
);
