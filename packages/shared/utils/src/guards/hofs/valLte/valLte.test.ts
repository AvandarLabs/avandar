import { valLte } from "@utils/guards/hofs/valLte/valLte.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("valLte", () => {
  it("tells whether a number is less than or equal to the threshold", () => {
    expect([-1, 0, 1].map(valLte(0))).toEqual([true, true, false]);
  });

  it("tells whether a string, bigint, or date is less than or equal to the threshold", () => {
    const start = new Date("2026-01-01");
    const end = new Date("2026-01-02");

    expect(["a", "b", "c"].map(valLte("b"))).toEqual([true, true, false]);
    expect([1n, 2n, 3n].map(valLte(2n))).toEqual([true, true, false]);
    expect(valLte(start)(end)).toBe(false);
    expect(valLte(end)(start)).toBe(true);
    expect(valLte(start)(new Date(start))).toBe(true);
  });

  it("is false for every number when the threshold is NaN", () => {
    expect([-1, 0, 1, Number.NaN].some(valLte(Number.NaN))).toBe(false);
  });

  it("accepts only values of the threshold's kind", () => {
    expectTypeOf(valLte(0)).parameter(0).toEqualTypeOf<number>();
    expectTypeOf(valLte("a")).parameter(0).toEqualTypeOf<string>();
    expectTypeOf(valLte(0n)).parameter(0).toEqualTypeOf<bigint>();
    expectTypeOf(valLte(new Date())).parameter(0).toEqualTypeOf<Date>();

    // @ts-expect-error -- a string list cannot be compared with a number
    ["a"].some(valLte(0));
    // @ts-expect-error -- a value that may be missing has no order
    [1, undefined].some(valLte(0));
  });
});
