import { describe, expectTypeOf, it } from "vitest";
import type {
  CanEqual,
  IsDiscriminatingValue,
  MembersWithValue,
  PropValue,
  ValidPropPath,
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

  it("is true only when enum or bigint literals split the union, and false for overlapping enums, brands, any, index signatures, and missing keys", () => {
    // oxlint-disable-next-line avandar/prefer-string-union -- enum overlap test
    enum Mode {
      X = "x",
      Y = "y",
    }
    enum NumMode {
      A = 1,
      B = 2,
    }
    const dyn = Math.random();
    enum Dyn {
      X = dyn,
    }

    type EnumTwo = { status: "x"; x: string } | { status: Mode.X; y: string };
    type EnumThree = EnumTwo | { status: "y"; z: number };
    type Branded = string & { readonly brand: "B" };
    type BrandTwo = { s: "x"; x: string } | { s: Branded; y: string };
    type BrandThree = BrandTwo | { s: "y"; z: number };
    type AnyUnion =
      // oxlint-disable-next-line typescript/no-explicit-any -- `any` test case
      { k: any; a: 1 } | { k: "a"; b: 2 } | { k: "z"; c: 3 };
    type DictUnion = { k: "a"; x: 1 } | Record<string, "a"> | { k: "b"; y: 2 };
    type MissingKeyUnion = { k: "a"; x: 1 } | { other: 2 };
    type BigIntUnion = { k: 1n; a: number } | { k: 2n; b: string };

    expectTypeOf<
      IsDiscriminatingValue<EnumTwo, "status", "x">
    >().toEqualTypeOf<false>();
    expectTypeOf<
      IsDiscriminatingValue<EnumThree, "status", "x">
    >().toEqualTypeOf<true>();
    expectTypeOf<
      MembersWithValue<EnumThree, "status", "x">
    >().toEqualTypeOf<EnumTwo>();

    expectTypeOf<
      IsDiscriminatingValue<{ n: 1 } | { n: NumMode.A }, "n", 1>
    >().toEqualTypeOf<false>();
    expectTypeOf<
      IsDiscriminatingValue<{ n: 1 } | { n: Dyn.X } | { n: 2 }, "n", 1>
    >().toEqualTypeOf<false>();

    expectTypeOf<
      IsDiscriminatingValue<BrandTwo, "s", "x">
    >().toEqualTypeOf<false>();
    expectTypeOf<
      IsDiscriminatingValue<BrandThree, "s", "x">
    >().toEqualTypeOf<false>();
    expectTypeOf<
      IsDiscriminatingValue<AnyUnion, "k", "a">
    >().toEqualTypeOf<false>();
    expectTypeOf<
      IsDiscriminatingValue<DictUnion, "k", "a">
    >().toEqualTypeOf<false>();
    expectTypeOf<
      IsDiscriminatingValue<MissingKeyUnion, "k", "a">
    >().toEqualTypeOf<false>();
    expectTypeOf<
      IsDiscriminatingValue<BigIntUnion, "k", 1n>
    >().toEqualTypeOf<true>();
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
    expectTypeOf<PropValue<{ a: string } | { b: string }, "a">>().toBeNever();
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

  it("adds undefined when a path continues past an unchecked key", () => {
    type Layer = { name: string; meta?: { level: number } };
    type Row = {
      layers: Layer[];
      byId: Record<string, Layer>;
      pair: [{ name: "first" }, { name: "second" }];
      // oxlint-disable-next-line typescript/no-explicit-any -- `any` test case
      loose: Record<string, any>;
    };

    expectTypeOf<PropValue<Row, "layers.0.name">>().toEqualTypeOf<
      string | undefined
    >();
    expectTypeOf<PropValue<Row, "byId.abc.name">>().toEqualTypeOf<
      string | undefined
    >();
    expectTypeOf<PropValue<Row, "pair.0.name">>().toEqualTypeOf<"first">();
    expectTypeOf<PropValue<Row, "loose.abc.name">>().toBeAny();
    expectTypeOf<PropValue<Row, "layers.0.meta.level">>().toBeNever();
  });

  it("preserves unknown properties without swallowing missing paths", () => {
    expectTypeOf<
      PropValue<{ amountType?: unknown }, "amountType">
    >().toEqualTypeOf<unknown>();
    expectTypeOf<
      PropValue<{ meta: { amountType?: unknown } }, "meta.amountType">
    >().toEqualTypeOf<unknown>();
    expectTypeOf<PropValue<{ a: unknown } | { b: number }, "a">>().toBeNever();
    expectTypeOf<PropValue<{ a: unknown }, "a.b">>().toBeNever();
  });
});

describe("ValidPropPath", () => {
  type Row = {
    meta: { count: never; note: unknown };
    maybe?: { count: number };
    items: Array<{ count: number }>;
  };

  it("is unknown when every step of the path exists", () => {
    expectTypeOf<ValidPropPath<Row, "meta.count">>().toEqualTypeOf<unknown>();
    expectTypeOf<ValidPropPath<Row, "meta.note">>().toEqualTypeOf<unknown>();
    expectTypeOf<
      ValidPropPath<Row, "items.0.count">
    >().toEqualTypeOf<unknown>();
  });

  it("is never when a step can be missing", () => {
    expectTypeOf<ValidPropPath<Row, "maybe.count">>().toBeNever();
    expectTypeOf<
      ValidPropPath<{ a: string } | { b: string }, "a">
    >().toBeNever();
  });
});
