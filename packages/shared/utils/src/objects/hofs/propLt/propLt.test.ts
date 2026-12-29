import { propLt } from "@utils/objects/hofs/propLt/propLt.ts";
import { describe, expect, it } from "vitest";

describe("propLt", () => {
  it("tells whether a property is less than the threshold", () => {
    const rows = [{ count: -1 }, { count: 0 }, { count: 1 }];

    expect(rows.map(propLt("count", 0))).toEqual([true, false, false]);
  });

  it("compares string, bigint and date properties", () => {
    const early = { name: "a", size: 1n, at: new Date("2026-01-01") };
    const late = { name: "b", size: 2n, at: new Date("2026-01-02") };

    expect([late].some(propLt("name", early.name))).toBe(false);
    expect([late].some(propLt("size", early.size))).toBe(false);
    expect([late].some(propLt("at", early.at))).toBe(false);
    expect([early].some(propLt("name", late.name))).toBe(true);
    expect([early].some(propLt("size", late.size))).toBe(true);
    expect([early].some(propLt("at", late.at))).toBe(true);
  });

  it("checks nested values via dot notation", () => {
    const rows = [{ meta: { level: 1 } }, { meta: { level: 3 } }];

    expect(rows.map(propLt("meta.level", 2))).toEqual([true, false]);
  });

  it("accepts only a threshold of the property's kind", () => {
    type Row = { count: number; note?: string };
    const rows: Row[] = [];

    // @ts-expect-error -- a number property cannot be compared with a string
    rows.some(propLt("count", "0"));
    // @ts-expect-error -- a property that may be missing has no order
    rows.some(propLt("note", "a"));
    // @ts-expect-error -- the property does not exist
    rows.some(propLt("total", 0));
    expect(rows).toEqual([]);
  });
});
