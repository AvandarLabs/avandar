import { describe, expectTypeOf, it } from "vitest";
import type {
  CanEqual,
  IsDiscriminatingValue,
  PropValue,
} from "@utils/objects/hofs/PropHelpers/PropHelpers.types.ts";

describe("CanEqual", () => {
  it("is unknown when the two types overlap", () => {
    expectTypeOf<
      CanEqual<string | undefined, string | null>
    >().toEqualTypeOf<unknown>();
    expectTypeOf<
      CanEqual<"open", "open" | "closed">
    >().toEqualTypeOf<unknown>();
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
    expectTypeOf<
      IsDiscriminatingValue<Shape, "kind", "circle">
    >().toEqualTypeOf<true>();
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
    expectTypeOf<
      IsDiscriminatingValue<Wide, "kind", "circle">
    >().toEqualTypeOf<false>();
  });
});

describe("PropValue", () => {
  it("prefers dotted traversal over own dotted keys and rejects invalid paths", () => {
    expectTypeOf<
      PropValue<{ meta: { count: string }; "meta.count": number }, "meta.count">
    >().toEqualTypeOf<string>();
    expectTypeOf<
      PropValue<{ "meta.count": number }, "meta.count">
    >().toBeNever();
    expectTypeOf<
      PropValue<{ meta?: { count: string } }, "meta.count">
    >().toBeNever();
    expectTypeOf<
      PropValue<{ meta: { count: number } | null }, "meta.count">
    >().toBeNever();
    expectTypeOf<
      PropValue<{ a: string } | { b: string }, "a">
    >().toBeNever();
    expectTypeOf<
      PropValue<
        | { kind: "a"; meta: { count: number } }
        | { kind: "b"; meta: { count: number } },
        "meta.count"
      >
    >().toEqualTypeOf<number>();
  });

  it("adds undefined for unchecked index-signature keys while keeping known keys", () => {
    expectTypeOf<PropValue<Record<string, number>, "score">>().toEqualTypeOf<
      number | undefined
    >();
    expectTypeOf<
      PropValue<{ totals: Record<string, number> }, "totals.open">
    >().toEqualTypeOf<number | undefined>();
    expectTypeOf<
      PropValue<
        { properties: Record<string, unknown> & { kind: { const: string } } },
        "properties.kind.const"
      >
    >().toEqualTypeOf<string>();
  });
});
