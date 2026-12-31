import { describe, expect, it } from "vitest";
import { areCellsOrderedNumbers } from "@/lib/ui/viz/axis/categoryAxis/areCellsOrderedNumbers/areCellsOrderedNumbers";

describe("areCellsOrderedNumbers", () => {
  it.each([
    ["rising numbers", [2020, 2021, 2024]],
    ["falling numbers", [3, 2, 1]],
    ["numeric text and bigints", ["2020", 2021n, 2022]],
  ])("is true for %s", (_name, cells) => {
    expect(areCellsOrderedNumbers(cells)).toBe(true);
  });

  it.each([
    ["numbers that change direction", [1, 3, 2]],
    ["a repeated number", [1, 1, 2]],
    ["a cell that is not a number", [1, null, 2]],
    ["names", ["a", "b"]],
    ["one number", [1]],
    ["no cells", []],
  ])("is false for %s", (_name, cells) => {
    expect(areCellsOrderedNumbers(cells)).toBe(false);
  });
});
