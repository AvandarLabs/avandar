import { prop } from "@utils/objects/hofs/prop/prop.ts";
import { propEq } from "@utils/objects/hofs/propEq/propEq.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("propEq", () => {
  it("returns true when the property equals the value", () => {
    type Item = { status: string };
    const isActive = propEq<Item, "status", string>("status", "active");

    expect(isActive({ status: "active" })).toBe(true);
  });

  it("returns false when the property does not equal the value", () => {
    type Item = { status: string };
    const isActive = propEq<Item, "status", string>("status", "active");

    expect(isActive({ status: "inactive" })).toBe(false);
  });

  it("works as a filter predicate", () => {
    type Item = { type: string; name: string };
    const items: Item[] = [
      { type: "fruit", name: "apple" },
      { type: "veggie", name: "carrot" },
      { type: "fruit", name: "banana" },
    ];

    const fruits = items.filter(propEq<Item, "type", string>("type", "fruit"));

    expect(fruits).toEqual([
      { type: "fruit", name: "apple" },
      { type: "fruit", name: "banana" },
    ]);
  });

  it("checks nested values via dot notation", () => {
    type Obj = { meta: { level: number } };
    const isLevel2 = propEq<Obj, "meta.level", number>("meta.level", 2);

    expect(isLevel2({ meta: { level: 2 } })).toBe(true);
    expect(isLevel2({ meta: { level: 3 } })).toBe(false);
  });

  it("accepts any value the property can equal, and rejects others", () => {
    type Item = { id: number; ownerId: string | null };
    const items: Item[] = [{ id: 1, ownerId: "a" }];
    const ownerId = "a" as string | undefined;

    expect(items.some(propEq("ownerId", ownerId))).toBe(true);
    // @ts-expect-error -- a number property never equals a string
    items.some(propEq("id", "1"));
  });

  it("narrows a union when compared with a single literal", () => {
    type Shape =
      | { kind: "circle"; radius: number }
      | { kind: "square"; side: number };
    const shapes: Shape[] = [];

    expectTypeOf(shapes.filter(propEq("kind", "circle"))).toEqualTypeOf<
      Array<Extract<Shape, { kind: "circle" }>>
    >();
  });

  it("does not narrow when the value is not a single literal", () => {
    type Shape = { kind: "circle" } | { kind: "square" } | { kind: "line" };
    const shapes: Shape[] = [{ kind: "line" }];
    const kind = "circle" as Shape["kind"];
    const other = "circle" as "circle" | "square";

    expectTypeOf(shapes.filter(propEq("kind", kind))).toEqualTypeOf<Shape[]>();
    expectTypeOf(shapes.filter(propEq("kind", other))).toEqualTypeOf<Shape[]>();
  });

  it("does not narrow across overlapping enum, branded, or any fields", () => {
    // oxlint-disable-next-line avandar/prefer-string-union -- enum overlap test
    enum Mode {
      X = "x",
    }
    type EnumRow = { status: "x"; x: string } | { status: Mode.X; y: string };
    const enumRows: EnumRow[] = [{ status: Mode.X, y: "ok" }];
    const enumFiltered = enumRows.filter(propEq("status", "x"));

    expectTypeOf(enumFiltered).toEqualTypeOf<EnumRow[]>();
    enumFiltered.forEach((row) => {
      // @ts-expect-error -- `Mode.X` member remains in the union
      void row.x;
    });

    type Branded = string & { readonly brand: "Branded" };
    type BrandRow = { s: "x"; x: string } | { s: Branded; y: string };
    const brandRows: BrandRow[] = [];
    expectTypeOf(brandRows.filter(propEq("s", "x"))).toEqualTypeOf<
      BrandRow[]
    >();

    type AnyRow =
      // oxlint-disable-next-line typescript/no-explicit-any -- `any` test case
      { k: any; a: 1 } | { k: "a"; b: 2 } | { k: "z"; c: 3 };
    const anyRows: AnyRow[] = [];
    expectTypeOf(anyRows.filter(propEq("k", "a"))).toEqualTypeOf<AnyRow[]>();
  });

  it("narrows a bigint literal union only for a single bigint literal", () => {
    type BigIntBrand = bigint & { readonly brand: "BigIntBrand" };
    type Row = { k: 1n; a: number } | { k: 2n; b: string };
    const rows: Row[] = [
      { k: 1n, a: 10 },
      { k: 2n, b: "two" },
    ];
    const wide = 1n as bigint;
    const branded = 1n as BigIntBrand;
    const union = 1n as 1n | 2n;

    expect(rows.filter(propEq("k", 1n))).toEqual([{ k: 1n, a: 10 }]);
    expectTypeOf(rows.filter(propEq("k", 1n))).toEqualTypeOf<
      Array<{ k: 1n; a: number }>
    >();
    expectTypeOf(rows.filter(propEq("k", wide))).toEqualTypeOf<Row[]>();
    expectTypeOf(rows.filter(propEq("k", branded))).toEqualTypeOf<Row[]>();
    expectTypeOf(rows.filter(propEq("k", union))).toEqualTypeOf<Row[]>();
  });

  it("accepts comparisons against properties typed unknown", () => {
    const prices: Array<{ amountType?: unknown }> = [
      { amountType: "free" },
      { amountType: "fixed" },
    ];
    const metadata: Array<{ key?: unknown }> = [{ key: "domain" }];
    const nested: Array<{ meta: { amountType?: unknown } }> = [
      { meta: { amountType: "free" } },
    ];
    const key = "domain" as string;

    expect(prices.some(propEq("amountType", "free"))).toBe(true);
    expect(metadata.some(propEq("key", key))).toBe(true);
    expect(nested.some(propEq("meta.amountType", "free"))).toBe(true);
  });

  it("compares a value past an array index or record key", () => {
    type Item = { name: string };
    type Row = { id: string; items: Item[]; byId: Record<string, Item> };
    const rows: Row[] = [
      { id: "a", items: [{ name: "x" }], byId: { k: { name: "x" } } },
      { id: "b", items: [{ name: "y" }], byId: { k: { name: "y" } } },
    ];

    const byIndex = rows.filter(propEq("items.0.name", "x"));
    const byKey = rows.filter(propEq("byId.k.name", "x"));

    expect(byIndex.map(prop("id"))).toEqual(["a"]);
    expect(byKey.map(prop("id"))).toEqual(["a"]);
    // @ts-expect-error -- a string never equals a number
    rows.filter(propEq("items.0.name", 1));
  });

  it("narrows a union of a literal and an object", () => {
    type Row =
      | { k: "a"; a: 1 }
      | { k: { z: number }; b: 2 }
      | { k: Date; c: 3 };
    const rows: Row[] = [
      { k: "a", a: 1 },
      { k: { z: 1 }, b: 2 },
    ];
    const sized: Array<{ k: "a"; a: 1 } | { k: { length: number }; b: 2 }> = [];

    const matches = rows.filter(propEq("k", "a"));

    expect(matches).toEqual([{ k: "a", a: 1 }]);
    expectTypeOf(matches).toEqualTypeOf<Array<{ k: "a"; a: 1 }>>();
    // A string has a length, so the second member can hold "a" too.
    expectTypeOf(sized.filter(propEq("k", "a"))).toEqualTypeOf<typeof sized>();
  });
});
