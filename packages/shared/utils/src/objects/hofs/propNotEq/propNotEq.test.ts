import { prop } from "@utils/objects/hofs/prop/prop.ts";
import { propNotEq } from "@utils/objects/hofs/propNotEq/propNotEq.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("propNotEq", () => {
  it("returns true when the property does not equal the value", () => {
    type Item = { status: string };
    const isNotActive = propNotEq<Item, "status", string>("status", "active");

    expect(isNotActive({ status: "inactive" })).toBe(true);
  });

  it("returns false when the property equals the value", () => {
    type Item = { status: string };
    const isNotActive = propNotEq<Item, "status", string>("status", "active");

    expect(isNotActive({ status: "active" })).toBe(false);
  });

  it("works as a filter predicate", () => {
    type Item = { type: string; name: string };
    const items: Item[] = [
      { type: "fruit", name: "apple" },
      { type: "veggie", name: "carrot" },
      { type: "fruit", name: "banana" },
    ];

    const nonFruits = items.filter(
      propNotEq<Item, "type", string>("type", "fruit"),
    );

    expect(nonFruits).toEqual([{ type: "veggie", name: "carrot" }]);
  });

  it("checks nested values via dot notation", () => {
    type Obj = { meta: { level: number } };
    const isNotLevel2 = propNotEq<Obj, "meta.level", number>("meta.level", 2);

    expect(isNotLevel2({ meta: { level: 3 } })).toBe(true);
    expect(isNotLevel2({ meta: { level: 2 } })).toBe(false);
  });

  it("accepts any value the property can equal, and rejects others", () => {
    type Item = { id: number; ownerId: string | null };
    const items: Item[] = [{ id: 1, ownerId: "a" }];
    const ownerId = "a" as string | undefined;

    expect(items.some(propNotEq("ownerId", ownerId))).toBe(false);
    // @ts-expect-error -- a number property never equals a string
    items.some(propNotEq("id", "1"));
  });

  it("narrows a union when compared with a single literal", () => {
    type Shape =
      | { kind: "circle"; radius: number }
      | { kind: "square"; side: number };
    const shapes: Shape[] = [];

    expectTypeOf(shapes.filter(propNotEq("kind", "circle"))).toEqualTypeOf<
      Array<Extract<Shape, { kind: "square" }>>
    >();
  });

  it("does not narrow when the value is not a single literal", () => {
    type Shape = { kind: "circle" } | { kind: "square" } | { kind: "line" };
    const shapes: Shape[] = [{ kind: "line" }];
    const kind = "circle" as Shape["kind"];
    const other = "circle" as "circle" | "square";

    expectTypeOf(shapes.filter(propNotEq("kind", kind))).toEqualTypeOf<
      Shape[]
    >();
    expectTypeOf(shapes.filter(propNotEq("kind", other))).toEqualTypeOf<
      Shape[]
    >();
  });

  it("does not narrow across overlapping enum, branded, or any fields", () => {
    // oxlint-disable-next-line avandar/prefer-string-union -- enum overlap test
    enum Mode {
      X = "x",
    }
    type EnumRow = { status: "x"; x: string } | { status: Mode.X; y: string };
    const enumRows: EnumRow[] = [{ status: Mode.X, y: "ok" }];
    expectTypeOf(enumRows.filter(propNotEq("status", "x"))).toEqualTypeOf<
      EnumRow[]
    >();

    type Branded = string & { readonly brand: "Branded" };
    type BrandRow = { s: "x"; x: string } | { s: Branded; y: string };
    const brandRows: BrandRow[] = [];
    expectTypeOf(brandRows.filter(propNotEq("s", "x"))).toEqualTypeOf<
      BrandRow[]
    >();

    type AnyRow =
      // oxlint-disable-next-line typescript/no-explicit-any -- `any` test case
      { k: any; a: 1 } | { k: "a"; b: 2 } | { k: "z"; c: 3 };
    const anyRows: AnyRow[] = [];
    expectTypeOf(anyRows.filter(propNotEq("k", "a"))).toEqualTypeOf<AnyRow[]>();
  });

  it("narrows a bigint literal union only for a single bigint literal", () => {
    type BigIntBrand = bigint & { readonly brand: "BigIntBrand" };
    type Row = { k: 1n; a: number } | { k: 2n; b: string };
    const rows: Row[] = [
      { k: 1n, a: 10 },
      { k: 2n, b: "two" },
    ];
    const wide: bigint = 1n;
    const branded = 1n as BigIntBrand;
    const union = 1n as 1n | 2n;

    expect(rows.filter(propNotEq("k", 1n))).toEqual([{ k: 2n, b: "two" }]);
    expectTypeOf(rows.filter(propNotEq("k", 1n))).toEqualTypeOf<
      Array<{ k: 2n; b: string }>
    >();
    expectTypeOf(rows.filter(propNotEq("k", wide))).toEqualTypeOf<Row[]>();
    expectTypeOf(rows.filter(propNotEq("k", branded))).toEqualTypeOf<Row[]>();
    expectTypeOf(rows.filter(propNotEq("k", union))).toEqualTypeOf<Row[]>();
  });

  it("excludes a matching value past an array index or record key", () => {
    type Item = { name: string };
    type Row = { id: string; items: Item[]; byId: Record<string, Item> };
    const rows: Row[] = [
      { id: "a", items: [{ name: "x" }], byId: { k: { name: "x" } } },
      { id: "b", items: [{ name: "y" }], byId: { k: { name: "y" } } },
    ];

    const byIndex = rows.filter(propNotEq("items.0.name", "x"));
    const byKey = rows.filter(propNotEq("byId.k.name", "x"));

    expect(byIndex.map(prop("id"))).toEqual(["b"]);
    expect(byKey.map(prop("id"))).toEqual(["b"]);
    // @ts-expect-error -- a string never equals a number
    rows.filter(propNotEq("items.0.name", 1));
  });

  it("narrows a union of a literal and an object", () => {
    type Row = { k: "a"; a: 1 } | { k: { z: number }; b: 2 };
    const rows: Row[] = [
      { k: "a", a: 1 },
      { k: { z: 1 }, b: 2 },
    ];

    const others = rows.filter(propNotEq("k", "a"));

    expect(others).toEqual([{ k: { z: 1 }, b: 2 }]);
    expectTypeOf(others).toEqualTypeOf<Array<{ k: { z: number }; b: 2 }>>();
  });
});
