import { describe, expect, it } from "vitest";
import { fitLabelListsToBudget } from "@/lib/agent/dataAgent/columnLabels/fitLabelListsToBudget/fitLabelListsToBudget";
import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";

/** A list of `count` labels of `length` characters each. */
function _createList(
  options: Readonly<{
    columnName: string;
    count: number;
    length: number;
    character?: string;
  }>,
): ColumnLabelList {
  return {
    columnName: options.columnName,
    labels: Array.from({ length: options.count }, () => {
      return (options.character ?? "x").repeat(options.length);
    }),
  };
}

describe("fitLabelListsToBudget", () => {
  it("keeps every list when they fit together, in the given order", () => {
    const long = _createList({ columnName: "Tipo", count: 20, length: 20 });
    const short = _createList({ columnName: "Estado", count: 8, length: 10 });

    expect(fitLabelListsToBudget([long, short])).toEqual({
      kept: [long, short],
      droppedColumnNames: [],
    });
  });

  it("drops the longest list first and names it", () => {
    // About 473, 473, and 945 tokens: the two short ones fit in 1,500.
    const longest = _createList({ columnName: "Zona", count: 60, length: 60 });
    const lists = [
      _createList({ columnName: "Estado", count: 30, length: 60 }),
      longest,
      _createList({ columnName: "Tipo", count: 30, length: 60 }),
    ];

    expect(fitLabelListsToBudget(lists)).toEqual({
      kept: [lists[0], lists[2]],
      droppedColumnNames: ["Zona"],
    });
  });

  it("counts a character outside ASCII as a whole token", () => {
    const arabic = (columnName: string): ColumnLabelList => {
      return _createList({ columnName, count: 30, length: 30, character: "م" });
    };

    // About 923 tokens each, so only one of the two fits.
    expect(
      fitLabelListsToBudget([arabic("الحالة"), arabic("النوع")])
        .droppedColumnNames,
    ).toEqual(["النوع"]);
  });

  it("leaves out a list that would not fit even on its own", () => {
    const tooLong = _createList({
      columnName: "الحالة",
      count: 30,
      length: 60,
      character: "م",
    });

    expect(fitLabelListsToBudget([tooLong])).toEqual({
      kept: [],
      droppedColumnNames: [],
    });
  });
});
