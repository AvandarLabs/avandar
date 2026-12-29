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

  it("rejects optional, nullable, missing-union, and dotted-conflict paths", () => {
    const optionalNested: Array<{ meta?: { count: string } }> = [];
    const nullableNested: Array<{ meta: { count: number } | null }> = [];
    const partialUnion: Array<{ a: string } | { b: string }> = [];
    const dottedConflict: Array<{
      meta: { count: string };
      "meta.count": number;
    }> = [];
    const requiredNested: Array<{ meta: { count: number; label: string } }> =
      [];
    // oxlint-disable-next-line typescript/no-explicit-any -- `any` is the case
    const anyRows: Array<{ n: any }> = [];

    // @ts-expect-error -- optional intermediate path has no order
    optionalNested.some(propGt("meta.count", 2));
    // @ts-expect-error -- optional intermediate path has no order
    optionalNested.some(propGt("meta.count", "2"));
    // @ts-expect-error -- nullable intermediate path has no order
    nullableNested.some(propGt("meta.count", 2));
    // @ts-expect-error -- absent union member key has no order
    partialUnion.some(propGt("a", 1));
    // @ts-expect-error -- absent union member key has no order
    partialUnion.some(propGt("a", "1"));
    // @ts-expect-error -- dotted traversal resolves to string, not number
    dottedConflict.some(propGt("meta.count", 2));

    expect(dottedConflict.some(propGt("meta.count", "2"))).toBe(false);
    expect(requiredNested.some(propGt("meta.count", 2))).toBe(false);
    expect(requiredNested.some(propGt("meta.label", "a"))).toBe(false);
    expect(anyRows.filter(propGt("n", "x"))).toEqual([]);
    expect(anyRows.filter(propGt("n", new Date("2026-01-01")))).toEqual([]);
  });

  it("rejects unchecked index-signature keys while allowing declared keys", () => {
    const dictRows: Array<Record<string, number>> = [];
    const nestedDict: Array<{ totals: Record<string, number> }> = [];
    const nestedItems: Array<{ items: Array<{ count: number }> }> = [];
    const mixed: Array<{ score: number; [key: string]: number }> = [];

    // @ts-expect-error -- unchecked index key may be undefined
    dictRows.some(propGt("score", 1));
    // @ts-expect-error -- nested unchecked index key may be undefined
    nestedDict.some(propGt("totals.open", 1));
    // @ts-expect-error -- the array element may be missing
    nestedItems.some(propGt("items.0.count", 1));

    expect(mixed.some(propGt("score", 1))).toBe(false);
  });
});
