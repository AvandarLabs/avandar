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
});
