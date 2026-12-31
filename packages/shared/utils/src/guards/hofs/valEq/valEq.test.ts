import { valEq } from "@utils/guards/hofs/valEq/valEq.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("valEq", () => {
  it("keeps only the values equal to the given value", () => {
    expect(["a", "", "b"].filter(valEq(""))).toEqual([""]);
  });

  it("narrows to the literal when the guard is stored before use", () => {
    const isBlank = valEq("");
    const status = "" as "" | "draft";

    if (isBlank(status)) {
      expectTypeOf(status).toEqualTypeOf<"">();
    } else {
      expectTypeOf(status).toEqualTypeOf<"draft">();
    }
  });

  it("narrows a literal union inside filter", () => {
    const statuses = ["", "draft"] as Array<"" | "draft">;

    expectTypeOf(statuses.filter(valEq(""))).toEqualTypeOf<Array<"">>();
  });

  it("does not narrow when the value is not a single literal", () => {
    const statuses: Array<"" | "draft" | "open"> = ["draft"];
    const status = "" as "" | "draft";
    const text: string = "draft";

    expectTypeOf(statuses.filter(valEq(status))).toEqualTypeOf<
      Array<"" | "draft" | "open">
    >();
    expectTypeOf(statuses.filter(valEq(text))).toEqualTypeOf<
      Array<"" | "draft" | "open">
    >();
  });

  it("narrows a bigint literal union only for a single bigint literal", () => {
    type BigIntBrand = bigint & { readonly brand: "BigIntBrand" };
    const values: Array<1n | 2n> = [1n, 2n];
    const wide: bigint = 1n;
    const branded = 1n as BigIntBrand;
    const union = 1n as 1n | 2n;

    expect(values.filter(valEq(1n))).toEqual([1n]);
    expectTypeOf(values.filter(valEq(1n))).toEqualTypeOf<Array<1n>>();
    expectTypeOf(values.filter(valEq(wide))).toEqualTypeOf<Array<1n | 2n>>();
    expectTypeOf(values.filter(valEq(branded))).toEqualTypeOf<Array<1n | 2n>>();
    expectTypeOf(values.filter(valEq(union))).toEqualTypeOf<Array<1n | 2n>>();
  });

  it("does not give plain booleans the brand of a branded one", () => {
    type Verified = true & { readonly brand: "Verified" };
    const verified = true as Verified;
    const flags: boolean[] = [true, false];

    const matches = flags.filter(valEq(verified));

    expect(matches).toEqual([true]);
    expectTypeOf(matches).toEqualTypeOf<boolean[]>();
    expectTypeOf(flags.filter(valEq(true))).toEqualTypeOf<Array<true>>();
  });
});
