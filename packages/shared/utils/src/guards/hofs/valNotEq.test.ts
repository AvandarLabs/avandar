import { valNotEq } from "@utils/guards/hofs/valNotEq.ts";
import { describe, expect, expectTypeOf, it } from "vitest";

describe("valNotEq", () => {
  it("drops the values equal to the given value", () => {
    expect(["a", "", "b"].filter(valNotEq(""))).toEqual(["a", "b"]);
  });

  it("keeps a string array typed as strings when excluding a literal", () => {
    const lines: string[] = ["a", ""];

    expectTypeOf(lines.filter(valNotEq(""))).toEqualTypeOf<string[]>();
  });

  it("removes only the given literal from a literal union", () => {
    const aggregations: Array<"none" | "sum" | "count"> = ["none", "sum"];

    expectTypeOf(aggregations.filter(valNotEq("none"))).toEqualTypeOf<
      Array<"sum" | "count">
    >();
  });

  it("keeps the list's type when the value is not a single literal", () => {
    const names: string[] = ["a", "b"];
    const name = "a" as string;
    const statuses = ["open"] as Array<"open" | "closed" | "draft">;
    const status = "open" as "open" | "closed";

    expect(names.filter(valNotEq(name))).toEqual(["b"]);
    expectTypeOf(names.filter(valNotEq(name))).toEqualTypeOf<string[]>();
    expectTypeOf(statuses.filter(valNotEq(status))).toEqualTypeOf<
      Array<"open" | "closed" | "draft">
    >();
  });
});
