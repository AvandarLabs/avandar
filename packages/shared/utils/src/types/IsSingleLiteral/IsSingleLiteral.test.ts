import { describe, expectTypeOf, it } from "vitest";
import type { IsSingleLiteral } from "@utils/types/IsSingleLiteral/IsSingleLiteral.types.ts";

describe("IsSingleLiteral", () => {
  it("is true for a type with exactly one value", () => {
    expectTypeOf<IsSingleLiteral<"draft">>().toEqualTypeOf<true>();
    expectTypeOf<IsSingleLiteral<3>>().toEqualTypeOf<true>();
    expectTypeOf<IsSingleLiteral<0n>>().toEqualTypeOf<true>();
    expectTypeOf<IsSingleLiteral<1n>>().toEqualTypeOf<true>();
    expectTypeOf<IsSingleLiteral<-42n>>().toEqualTypeOf<true>();
    expectTypeOf<IsSingleLiteral<true>>().toEqualTypeOf<true>();
    expectTypeOf<IsSingleLiteral<false>>().toEqualTypeOf<true>();
    expectTypeOf<IsSingleLiteral<null>>().toEqualTypeOf<true>();
    expectTypeOf<IsSingleLiteral<undefined>>().toEqualTypeOf<true>();
  });

  it("is false for unions and wide types", () => {
    type ItemId = string & { readonly brand: "ItemId" };
    type BigIntId = bigint & { readonly brand: "BigIntId" };
    type OneId = 1n & { readonly brand: "OneId" };
    type Verified = true & { readonly brand: "Verified" };
    type Rejected = false & { readonly brand: "Rejected" };

    expectTypeOf<IsSingleLiteral<"a" | "b">>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<string>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<number>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<bigint>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<1n | 2n>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<BigIntId>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<OneId>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<Verified>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<Rejected>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<boolean>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<`id-${string}`>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<ItemId>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<Date>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<unknown>>().toEqualTypeOf<false>();
    // oxlint-disable-next-line typescript/no-explicit-any -- `any` is the case
    expectTypeOf<IsSingleLiteral<any>>().toEqualTypeOf<false>();
    expectTypeOf<IsSingleLiteral<never>>().toEqualTypeOf<false>();
  });
});
