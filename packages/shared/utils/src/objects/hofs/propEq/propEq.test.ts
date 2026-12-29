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
    expectTypeOf(shapes.filter(propEq("kind", other))).toEqualTypeOf<
      Shape[]
    >();
  });
});
