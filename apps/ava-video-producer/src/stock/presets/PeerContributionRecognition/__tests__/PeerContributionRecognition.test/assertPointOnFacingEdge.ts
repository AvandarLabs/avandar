import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";

/**
 * Asserts that a point lies on the edge of a card: on the side it comes from,
 * or on the bottom edge in the half on that side.
 */
export function assertPointOnFacingEdge({
  object,
  side,
  x,
  y,
}: Readonly<{
  object: string;
  side: "left" | "right";
  x: number;
  y: number;
}>): void {
  const [left, top, width, height] = ["x", "y", "width", "height"].map(
    (name) => {
      return SvgAttributes.getNumberFromMarkup({ attributes: object, name });
    },
  );
  const middle = left + width / 2;
  const isOnSide =
    x === (side === "right" ? left + width : left) &&
    y > top &&
    y < top + height;
  const isOnBottom =
    y === top + height &&
    (side === "right"
      ? x > middle && x < left + width
      : x < middle && x > left);
  assert.ok(isOnSide || isOnBottom, `${x}, ${y}`);
}
