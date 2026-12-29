import type { ComparableKind } from "@utils/types/Comparable/Comparable.types.ts";
import { describe, expectTypeOf, it } from "vitest";

describe("Type: ComparableKind", () => {
  it("widens literal and wide comparable types to their kind", () => {
    expectTypeOf<ComparableKind<0>>().toEqualTypeOf<number>();
    expectTypeOf<ComparableKind<number>>().toEqualTypeOf<number>();
    expectTypeOf<ComparableKind<"a">>().toEqualTypeOf<string>();
    expectTypeOf<ComparableKind<string>>().toEqualTypeOf<string>();
    expectTypeOf<ComparableKind<0n>>().toEqualTypeOf<bigint>();
    expectTypeOf<ComparableKind<bigint>>().toEqualTypeOf<bigint>();
    expectTypeOf<ComparableKind<Date>>().toEqualTypeOf<Date>();
  });

  it("maps mixed comparable unions to never", () => {
    expectTypeOf<ComparableKind<number | string>>().toBeNever();
    expectTypeOf<ComparableKind<0 | "a">>().toBeNever();
    expectTypeOf<ComparableKind<bigint | Date>>().toBeNever();
  });

  it("maps nullable or undefined comparable types to never", () => {
    expectTypeOf<ComparableKind<number | undefined>>().toBeNever();
    expectTypeOf<ComparableKind<string | null>>().toBeNever();
    expectTypeOf<ComparableKind<Date | null | undefined>>().toBeNever();
  });
});
