import { valNotEq } from "@utils/guards/hofs/valNotEq/valNotEq.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("valNotEq", () => {
  it("drops the values equal to the given value", () => {
    expect(["a", "", "b"].filter(valNotEq(""))).toEqual(["a", "b"]);
  });

  it("keeps a string array typed as strings when excluding a literal", () => {
    const lines: string[] = ["a", ""];

    expectTypeOf(lines.filter(valNotEq(""))).toEqualTypeOf<string[]>();
  });

  it("removes only the given literal from a literal union", () => {
    const aggregations: Array<"none" | "sum" | "count"> = ["none", "sum"];

    expectTypeOf(aggregations.filter(valNotEq("none"))).toEqualTypeOf<
      Array<"sum" | "count">
    >();
  });

  it("keeps the list's type when the value is not a single literal", () => {
    const names: string[] = ["a", "b"];
    const name: string = "a";
    const statuses: Array<"open" | "closed" | "draft"> = ["open"];
    const status = "open" as "open" | "closed";

    expect(names.filter(valNotEq(name))).toEqual(["b"]);
    expectTypeOf(names.filter(valNotEq(name))).toEqualTypeOf<string[]>();
    expectTypeOf(statuses.filter(valNotEq(status))).toEqualTypeOf<
      Array<"open" | "closed" | "draft">
    >();
  });

  it("keeps the else branch non-never when excluding a literal from a wide type", () => {
    const names: string[] = ["a", ""];
    if (names.every(valNotEq(""))) {
      expectTypeOf(names).toEqualTypeOf<string[]>();
    } else {
      expectTypeOf(names).toEqualTypeOf<string[]>();
      expect(names.length).toBe(2);
    }

    const name: string = "";
    if (valNotEq("")(name)) {
      expectTypeOf(name).toEqualTypeOf<string>();
    } else {
      expectTypeOf(name).toEqualTypeOf<string>();
    }
  });

  it("narrows a bigint literal union only for a single bigint literal", () => {
    type BigIntBrand = bigint & { readonly brand: "BigIntBrand" };
    const values: Array<1n | 2n> = [1n, 2n];
    const wide: bigint = 1n;
    const branded = 1n as BigIntBrand;
    const union = 1n as 1n | 2n;

    expect(values.filter(valNotEq(1n))).toEqual([2n]);
    expectTypeOf(values.filter(valNotEq(1n))).toEqualTypeOf<Array<2n>>();
    expectTypeOf(values.filter(valNotEq(wide))).toEqualTypeOf<Array<1n | 2n>>();
    expectTypeOf(values.filter(valNotEq(branded))).toEqualTypeOf<
      Array<1n | 2n>
    >();
    expectTypeOf(values.filter(valNotEq(union))).toEqualTypeOf<
      Array<1n | 2n>
    >();
  });
});
