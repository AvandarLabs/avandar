import { valGt } from "@utils/guards/hofs/valGt/valGt.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("valGt", () => {
  it("tells whether a number is greater than the threshold", () => {
    expect([-1, 0, 1].map(valGt(0))).toEqual([false, false, true]);
  });

  it("tells whether a string, bigint, or date is greater than the threshold", () => {
    const start = new Date("2026-01-01");
    const end = new Date("2026-01-02");

    expect(["a", "b", "c"].map(valGt("b"))).toEqual([false, false, true]);
    expect([1n, 2n, 3n].map(valGt(2n))).toEqual([false, false, true]);
    expect(valGt(start)(end)).toBe(true);
    expect(valGt(end)(start)).toBe(false);
    expect(valGt(start)(new Date(start))).toBe(false);
  });

  it("is false for every number when the threshold is NaN", () => {
    expect([-1, 0, 1, Number.NaN].some(valGt(Number.NaN))).toBe(false);
  });

  it("accepts only values of the threshold's kind", () => {
    expectTypeOf(valGt(0)).parameter(0).toEqualTypeOf<number>();
    expectTypeOf(valGt("a")).parameter(0).toEqualTypeOf<string>();
    expectTypeOf(valGt(0n)).parameter(0).toEqualTypeOf<bigint>();
    expectTypeOf(valGt(new Date())).parameter(0).toEqualTypeOf<Date>();

    // @ts-expect-error -- a string list cannot be compared with a number
    ["a"].some(valGt(0));
    // @ts-expect-error -- a value that may be missing has no order
    [1, undefined].some(valGt(0));
  });
});
