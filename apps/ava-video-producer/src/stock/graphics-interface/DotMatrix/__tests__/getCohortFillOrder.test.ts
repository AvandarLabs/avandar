import assert from "node:assert/strict";
import test from "node:test";
import { getCohortFillOrder } from "../getCohortFillOrder";

test("every cohort size fills each of its dots once", () => {
  Array.from({ length: 100 }, (_, index) => {
    return index + 1;
  }).forEach((total) => {
    const order = getCohortFillOrder(total);
    assert.equal(order.length, total);
    assert.equal(new Set(order).size, total);
  });
});

test("it starts in the middle and takes the farthest dot next", () => {
  // Row 2 of 5, column 9: the first of the two dots nearest the middle.
  const order = getCohortFillOrder(100);
  assert.equal(order[0], 49);
  const cells = order.map((index) => {
    return { row: Math.floor(index / 20), column: index % 20 };
  });
  const getReach = (options: { of: number; before: number }) => {
    return Math.min(
      ...cells.slice(0, options.before).map(({ row, column }) => {
        const cell = cells[options.of];
        return (cell.row - row) ** 2 + (cell.column - column) ** 2;
      }),
    );
  };
  cells.slice(1).forEach((_, offset) => {
    const before = offset + 1;
    const reach = getReach({ of: before, before });
    cells.slice(before + 1).forEach((_later, laterOffset) => {
      const other = before + 1 + laterOffset;
      const otherReach = getReach({ of: other, before });
      assert.ok(otherReach <= reach);
      // Equally far dots go row by row.
      assert.ok(otherReach < reach || order[before] < order[other]);
    });
  });
});

test("the first sixteen of a full cohort reach every quadrant", () => {
  const quadrants = getCohortFillOrder(100)
    .slice(0, 16)
    .filter((index) => {
      return Math.floor(index / 20) !== 2;
    })
    .map((index) => {
      return `${Math.floor(index / 20) < 2}-${index % 20 < 10}`;
    });
  assert.equal(new Set(quadrants).size, 4);
});
