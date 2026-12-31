import { valLt } from "@utils/guards/hofs/valLt/valLt.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("valLt", () => {
  it("tells whether a number is less than the threshold", () => {
    expect([-1, 0, 1].map(valLt(0))).toEqual([true, false, false]);
  });

  it("tells whether a string, bigint, or date is less than the threshold", () => {
    const start = new Date("2026-01-01");
    const end = new Date("2026-01-02");

    expect(["a", "b", "c"].map(valLt("b"))).toEqual([true, false, false]);
    expect([1n, 2n, 3n].map(valLt(2n))).toEqual([true, false, false]);
    expect(valLt(start)(end)).toBe(false);
    expect(valLt(end)(start)).toBe(true);
    expect(valLt(start)(new Date(start))).toBe(false);
  });

  it("is false for every number when the threshold is NaN", () => {
    expect([-1, 0, 1, Number.NaN].some(valLt(Number.NaN))).toBe(false);
  });

  it("accepts only values of the threshold's kind", () => {
    expectTypeOf(valLt(0)).parameter(0).toEqualTypeOf<number>();
    expectTypeOf(valLt("a")).parameter(0).toEqualTypeOf<string>();
    expectTypeOf(valLt(0n)).parameter(0).toEqualTypeOf<bigint>();
    expectTypeOf(valLt(new Date())).parameter(0).toEqualTypeOf<Date>();

    // @ts-expect-error -- a string list cannot be compared with a number
    ["a"].some(valLt(0));
    // @ts-expect-error -- a value that may be missing has no order
    [1, undefined].some(valLt(0));
  });
});
