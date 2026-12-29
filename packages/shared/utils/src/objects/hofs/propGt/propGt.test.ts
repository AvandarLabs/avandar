import { propGt } from "@utils/objects/hofs/propGt/propGt.ts";
import { describe, expect, it } from "vitest";

describe("propGt", () => {
  it("tells whether a property is greater than the threshold", () => {
    const rows = [{ count: -1 }, { count: 0 }, { count: 1 }];

    expect(rows.map(propGt("count", 0))).toEqual([false, false, true]);
  });

  it("compares string, bigint and date properties", () => {
    const early = { name: "a", size: 1n, at: new Date("2026-01-01") };
    const late = { name: "b", size: 2n, at: new Date("2026-01-02") };

    expect([late].some(propGt("name", early.name))).toBe(true);
    expect([late].some(propGt("size", early.size))).toBe(true);
    expect([late].some(propGt("at", early.at))).toBe(true);
    expect([early].some(propGt("name", late.name))).toBe(false);
    expect([early].some(propGt("size", late.size))).toBe(false);
    expect([early].some(propGt("at", late.at))).toBe(false);
  });

  it("checks nested values via dot notation", () => {
    const rows = [{ meta: { level: 1 } }, { meta: { level: 3 } }];

    expect(rows.map(propGt("meta.level", 2))).toEqual([false, true]);
  });

  it("accepts only a threshold of the property's kind", () => {
    type Row = { count: number; note?: string };
    const rows: Row[] = [];

    // @ts-expect-error -- a number property cannot be compared with a string
    rows.some(propGt("count", "0"));
    // @ts-expect-error -- a property that may be missing has no order
    rows.some(propGt("note", "a"));
    // @ts-expect-error -- the property does not exist
    rows.some(propGt("total", 0));
    expect(rows).toEqual([]);
  });
});
