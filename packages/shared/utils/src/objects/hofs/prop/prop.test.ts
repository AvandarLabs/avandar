import { prop } from "@utils/objects/hofs/prop/prop.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("prop", () => {
  it("returns a function that gets a top-level key", () => {
    type Item = { name: string; age: number };
    const getName = prop<Item, "name", string>("name");

    expect(getName({ name: "Alice", age: 30 })).toBe("Alice");
  });

  it("works as a mapper for arrays", () => {
    type Item = { id: number; label: string };
    const items: Item[] = [
      { id: 1, label: "a" },
      { id: 2, label: "b" },
    ];

    const ids = items.map(prop<Item, "id", number>("id"));

    expect(ids).toEqual([1, 2]);
  });

  it("accesses nested values via dot notation", () => {
    type Obj = { meta: { color: string } };
    const getColor = prop<Obj, "meta.color", string>("meta.color");

    expect(getColor({ meta: { color: "red" } })).toBe("red");
  });

  it("returns undefined for a missing top-level key", () => {
    type Item = { id: number; note?: string };
    const items: Item[] = [{ id: 1 }];

    expect(items.map(prop("note"))).toEqual([undefined]);
  });

  it("infers each property's own type", () => {
    type Item = { id: number; note?: string; meta: { color: "red" } };
    const items: Item[] = [];

    expectTypeOf(items.map(prop("id"))).toEqualTypeOf<number[]>();
    expectTypeOf(items.map(prop("note"))).toEqualTypeOf<
      Array<string | undefined>
    >();
    expectTypeOf(items.map(prop("meta.color"))).toEqualTypeOf<Array<"red">>();
  });

  it("reads a key of a generic item type", () => {
    const listKeys = <T extends { key: string }>(
      items: readonly T[],
    ): string[] => {
      return items.map(prop("key"));
    };

    const listGenericId = <T extends { id: string }>(
      items: readonly T[],
    ): Array<T["id"]> => {
      return items.map(prop("id"));
    };

    expect(listKeys([{ key: "a" }, { key: "b" }])).toEqual(["a", "b"]);
    expect(listGenericId([{ id: "1" }, { id: "2" }])).toEqual(["1", "2"]);
  });

  it("adds undefined for unchecked index signatures and prefers dotted traversal over own dotted keys", () => {
    const dictRows: Array<Record<string, number>> = [];
    const mixedRows: Array<{ score: number; [key: string]: number }> = [];
    const nestedMixed: Array<{
      meta: { count: string };
      [key: string]: unknown;
    }> = [];
    const dottedConflict: Array<{
      meta: { count: string };
      "meta.count": number;
    }> = [];
    const finiteDict: Array<Record<"a" | "b", number>> = [];
    const unionDict: Array<{ a: number } | Record<string, number>> = [];

    expectTypeOf(dictRows.map(prop("score"))).toEqualTypeOf<
      Array<number | undefined>
    >();
    expectTypeOf(mixedRows.map(prop("score"))).toEqualTypeOf<number[]>();
    expectTypeOf(mixedRows.map(prop("other"))).toEqualTypeOf<
      Array<number | undefined>
    >();
    expectTypeOf(nestedMixed.map(prop("meta.count"))).toEqualTypeOf<string[]>();
    expectTypeOf(nestedMixed.map(prop("other"))).toEqualTypeOf<unknown[]>();
    expectTypeOf(dottedConflict.map(prop("meta.count"))).toEqualTypeOf<
      string[]
    >();
    expectTypeOf(finiteDict.map(prop("a"))).toEqualTypeOf<number[]>();
    expectTypeOf(unionDict.map(prop("a"))).toEqualTypeOf<
      Array<number | undefined>
    >();
  });

  it("adds undefined when a path crosses an array index or record key", () => {
    type Item = { name: string };
    const rows: Array<{ items: Item[]; byId: Record<string, Item> }> = [
      { items: [{ name: "a" }], byId: { x: { name: "b" } } },
    ];

    const itemNames = rows.map(prop("items.0.name"));
    const recordNames = rows.map(prop("byId.x.name"));

    expect(itemNames).toEqual(["a"]);
    expect(recordNames).toEqual(["b"]);
    expectTypeOf(itemNames).toEqualTypeOf<Array<string | undefined>>();
    expectTypeOf(recordNames).toEqualTypeOf<Array<string | undefined>>();
  });

  it("rejects a path with a step that can be missing", () => {
    const optional: Array<{ meta?: { count: number } }> = [];
    const nullable: Array<{ meta: { count: number } | null }> = [];
    const ownDotted: Array<{ "meta.count": number }> = [];
    const partialUnion: Array<{ a: string } | { b: string }> = [];
    const special: Array<{ meta: { none: never; any: unknown } }> = [];

    // @ts-expect-error -- `meta` may be undefined
    optional.map(prop("meta.count"));
    // @ts-expect-error -- `meta` may be null
    nullable.map(prop("meta.count"));
    // @ts-expect-error -- a dot always means a nested read
    ownDotted.map(prop("meta.count"));
    // @ts-expect-error -- only one member of the union has `a`
    partialUnion.map(prop("a"));

    expectTypeOf(special.map(prop("meta.none"))).toEqualTypeOf<never[]>();
    expectTypeOf(special.map(prop("meta.any"))).toEqualTypeOf<unknown[]>();
  });
});
