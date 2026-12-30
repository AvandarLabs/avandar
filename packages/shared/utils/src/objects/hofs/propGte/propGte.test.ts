import { propGte } from "@utils/objects/hofs/propGte/propGte.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("propGte", () => {
  it("tells whether a property is greater than or equal to the threshold", () => {
    const rows = [{ count: -1 }, { count: 0 }, { count: 1 }];

    expect(rows.map(propGte("count", 0))).toEqual([false, true, true]);
  });

  it("tells whether a string, bigint, or date property is greater than or equal to the threshold", () => {
    const early = { name: "a", size: 1n, at: new Date("2026-01-01") };
    const late = { name: "b", size: 2n, at: new Date("2026-01-02") };

    expect([late].some(propGte("name", early.name))).toBe(true);
    expect([late].some(propGte("size", early.size))).toBe(true);
    expect([late].some(propGte("at", early.at))).toBe(true);
    expect([early].some(propGte("name", late.name))).toBe(false);
    expect([early].some(propGte("size", late.size))).toBe(false);
    expect([early].some(propGte("at", late.at))).toBe(false);
  });

  it("tells whether a nested dot-path property is greater than or equal to the threshold", () => {
    const rows = [{ meta: { level: 1 } }, { meta: { level: 3 } }];

    expect(rows.map(propGte("meta.level", 2))).toEqual([false, true]);
  });

  it("accepts only a threshold of the property's kind", () => {
    type Row = { count: number; note?: string };
    const rows: Row[] = [];

    // @ts-expect-error -- a number property cannot be compared with a string
    rows.some(propGte("count", "0"));
    // @ts-expect-error -- a property that may be missing has no order
    rows.some(propGte("note", "a"));
    // @ts-expect-error -- the property does not exist
    rows.some(propGte("total", 0));
    expectTypeOf(rows.some(propGte("count", 0))).toEqualTypeOf<boolean>();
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

    // @ts-expect-error -- optional intermediate path has no order
    optionalNested.some(propGte("meta.count", 2));
    // @ts-expect-error -- optional intermediate path has no order
    optionalNested.some(propGte("meta.count", "2"));
    // @ts-expect-error -- nullable intermediate path has no order
    nullableNested.some(propGte("meta.count", 2));
    // @ts-expect-error -- absent union member key has no order
    partialUnion.some(propGte("a", 1));
    // @ts-expect-error -- absent union member key has no order
    partialUnion.some(propGte("a", "1"));
    // @ts-expect-error -- dotted traversal resolves to string, not number
    dottedConflict.some(propGte("meta.count", 2));

    expectTypeOf(
      dottedConflict.some(propGte("meta.count", "2")),
    ).toEqualTypeOf<boolean>();
    expectTypeOf(
      requiredNested.some(propGte("meta.count", 2)),
    ).toEqualTypeOf<boolean>();
    expectTypeOf(
      requiredNested.some(propGte("meta.label", "a")),
    ).toEqualTypeOf<boolean>();
  });
});
