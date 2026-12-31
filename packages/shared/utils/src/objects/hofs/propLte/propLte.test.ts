import { propLte } from "@utils/objects/hofs/propLte/propLte.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("propLte", () => {
  it("tells whether a property is less than or equal to the threshold", () => {
    const rows = [{ count: -1 }, { count: 0 }, { count: 1 }];

    expect(rows.map(propLte("count", 0))).toEqual([true, true, false]);
  });

  it("tells whether a string, bigint, or date property is less than or equal to the threshold", () => {
    const early = { name: "a", size: 1n, at: new Date("2026-01-01") };
    const late = { name: "b", size: 2n, at: new Date("2026-01-02") };

    expect([late].some(propLte("name", early.name))).toBe(false);
    expect([late].some(propLte("size", early.size))).toBe(false);
    expect([late].some(propLte("at", early.at))).toBe(false);
    expect([early].some(propLte("name", late.name))).toBe(true);
    expect([early].some(propLte("size", late.size))).toBe(true);
    expect([early].some(propLte("at", late.at))).toBe(true);
  });

  it("tells whether a nested dot-path property is less than or equal to the threshold", () => {
    const rows = [{ meta: { level: 1 } }, { meta: { level: 3 } }];

    expect(rows.map(propLte("meta.level", 2))).toEqual([true, false]);
  });

  it("accepts only a threshold of the property's kind", () => {
    type Row = { count: number; note?: string };
    const rows: Row[] = [];

    // @ts-expect-error -- a number property cannot be compared with a string
    rows.some(propLte("count", "0"));
    // @ts-expect-error -- a property that may be missing has no order
    rows.some(propLte("note", "a"));
    // @ts-expect-error -- the property does not exist
    rows.some(propLte("total", 0));
    expectTypeOf(rows.some(propLte("count", 0))).toEqualTypeOf<boolean>();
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
    optionalNested.some(propLte("meta.count", 2));
    // @ts-expect-error -- optional intermediate path has no order
    optionalNested.some(propLte("meta.count", "2"));
    // @ts-expect-error -- nullable intermediate path has no order
    nullableNested.some(propLte("meta.count", 2));
    // @ts-expect-error -- absent union member key has no order
    partialUnion.some(propLte("a", 1));
    // @ts-expect-error -- absent union member key has no order
    partialUnion.some(propLte("a", "1"));
    // @ts-expect-error -- dotted traversal resolves to string, not number
    dottedConflict.some(propLte("meta.count", 2));

    expectTypeOf(
      dottedConflict.some(propLte("meta.count", "2")),
    ).toEqualTypeOf<boolean>();
    expectTypeOf(
      requiredNested.some(propLte("meta.count", 2)),
    ).toEqualTypeOf<boolean>();
    expectTypeOf(
      requiredNested.some(propLte("meta.label", "a")),
    ).toEqualTypeOf<boolean>();
  });
});
