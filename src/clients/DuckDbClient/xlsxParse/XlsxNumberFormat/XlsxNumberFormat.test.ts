import { describe, expect, it } from "vitest";
import { XlsxNumberFormat } from "./XlsxNumberFormat";

describe("XlsxNumberFormat", () => {
  it.each([
    ["General", "general"],
    ["0.00", "number"],
    ["yyyy-mm-dd", "date"],
    ["mmm", "date"],
    ["m/d/yy h:mm", "timestamp"],
    ["[$-409]d\\-mmm\\-yyyy;@", "date"],
    ["[h]:mm:ss", "number"],
    ["mm:ss", "number"],
    ["h:mm AM/PM", "number"],
    ['0 "days"', "number"],
    ["0\\d", "number"],
    ["#,##0_d", "number"],
    ["[Red]0.00", "number"],
    ["[Black]yyyy", "date"],
    ["0;yyyy", "number"],
    ['yyyy "unclosed', "number"],
  ])("reads the format code %s as %s", (formatCode, kind) => {
    expect(XlsxNumberFormat.fromFormatCode(formatCode)).toBe(kind);
  });

  it.each([
    [0, "general"],
    [9, "number"],
    [14, "date"],
    [18, "number"],
    [22, "timestamp"],
    [57, "date"],
  ])("reads the built-in format %d as %s", (formatId, kind) => {
    expect(XlsxNumberFormat.fromBuiltInFormatId(formatId)).toBe(kind);
  });
});
