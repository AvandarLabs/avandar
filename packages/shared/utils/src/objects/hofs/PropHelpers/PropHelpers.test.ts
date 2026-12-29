import type {
  CanEqual,
  IsDiscriminatingValue,
} from "@utils/objects/hofs/PropHelpers/PropHelpers.types.ts";
import { describe, expectTypeOf, it } from "vitest";

describe("CanEqual", () => {
  it("is unknown when the two types overlap", () => {
    expectTypeOf<CanEqual<string | undefined, string | null>>().toEqualTypeOf<
      unknown
    >();
    expectTypeOf<CanEqual<"open", "open" | "closed">>().toEqualTypeOf<
      unknown
    >();
  });

  it("is never when the two types are disjoint", () => {
    expectTypeOf<CanEqual<string, number>>().toEqualTypeOf<never>();
    expectTypeOf<CanEqual<"open", "closed">>().toEqualTypeOf<never>();
  });
});

describe("IsDiscriminatingValue", () => {
  type Shape =
    | { kind: "circle"; radius: number }
    | { kind: "square"; side: number };

  it("is true when a single literal splits the union", () => {
    expectTypeOf<IsDiscriminatingValue<Shape, "kind", "circle">>().toEqualTypeOf<
      true
    >();
  });

  it("is false for non-literals, unmatched values, full matches, and wide fields", () => {
    type Wide = { kind: string } | { kind: number };

    expectTypeOf<
      IsDiscriminatingValue<Shape, "kind", "circle" | "square">
    >().toEqualTypeOf<false>();
    expectTypeOf<
      IsDiscriminatingValue<Shape, "kind", "triangle">
    >().toEqualTypeOf<false>();
    expectTypeOf<
      IsDiscriminatingValue<{ kind: "circle" }, "kind", "circle">
    >().toEqualTypeOf<false>();
    expectTypeOf<IsDiscriminatingValue<Wide, "kind", "circle">>().toEqualTypeOf<
      false
    >();
  });
});
