import { valGte } from "@utils/guards/hofs/valGte/valGte.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("valGte", () => {
  it("tells whether a number is greater than or equal to the threshold", () => {
    expect([-1, 0, 1].map(valGte(0))).toEqual([false, true, true]);
  });

  it("tells whether a string, bigint, or date is greater than or equal to the threshold", () => {
    const start = new Date("2026-01-01");
    const end = new Date("2026-01-02");

    expect(["a", "b", "c"].map(valGte("b"))).toEqual([false, true, true]);
    expect([1n, 2n, 3n].map(valGte(2n))).toEqual([false, true, true]);
    expect(valGte(start)(end)).toBe(true);
    expect(valGte(end)(start)).toBe(false);
    expect(valGte(start)(new Date(start))).toBe(true);
  });

  it("is false for every number when the threshold is NaN", () => {
    expect([-1, 0, 1, Number.NaN].some(valGte(Number.NaN))).toBe(false);
  });

  it("accepts only values of the threshold's kind", () => {
    expectTypeOf(valGte(0)).parameter(0).toEqualTypeOf<number>();
    expectTypeOf(valGte("a")).parameter(0).toEqualTypeOf<string>();
    expectTypeOf(valGte(0n)).parameter(0).toEqualTypeOf<bigint>();
    expectTypeOf(valGte(new Date())).parameter(0).toEqualTypeOf<Date>();

    // @ts-expect-error -- a string list cannot be compared with a number
    ["a"].some(valGte(0));
    // @ts-expect-error -- a value that may be missing has no order
    [1, undefined].some(valGte(0));
  });
});
