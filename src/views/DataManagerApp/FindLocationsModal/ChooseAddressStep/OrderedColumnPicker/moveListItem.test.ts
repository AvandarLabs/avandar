import { describe, expect, it } from "vitest";
import { moveListItem } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/moveListItem";

describe("moveListItem", () => {
  it("moves an item to a new position", () => {
    expect(
      moveListItem({ items: ["a", "b", "c"], fromIndex: 2, toIndex: 0 }),
    ).toEqual(["c", "a", "b"]);
  });

  it("leaves the list alone when a position is out of range", () => {
    expect(
      moveListItem({ items: ["a", "b"], fromIndex: 1, toIndex: 2 }),
    ).toEqual(["a", "b"]);
  });
});
