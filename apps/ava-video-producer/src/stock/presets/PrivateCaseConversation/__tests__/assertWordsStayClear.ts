import assert from "node:assert/strict";
import { getLetterBoxFromDrawnText } from "./getLetterBoxFromDrawnText";
import { isInside, isOverlapping, type Box } from "./getPaintedInkFromMarkup";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

const CANVAS: Box = { left: 0, top: 0, right: 960, bottom: 600 };

/**
 * Checks that every visible text of a frame is on the canvas, clear of every
 * other text, and clear of what must not touch it.
 *
 * @param options.getObstacles What one text, given its letters, must not touch.
 */
export function assertWordsStayClear({
  texts,
  getObstacles,
  message,
}: Readonly<{
  texts: readonly DrawnText[];
  getObstacles: (letters: Box) => readonly Box[];
  message: string;
}>): void {
  const words = texts
    .filter(({ label }) => {
      return label.trim();
    })
    .map((text) => {
      return { label: text.label, box: getLetterBoxFromDrawnText(text) };
    });
  words.forEach(({ label, box }, index) => {
    const where = `${message}: ${label}`;
    assert.ok(isInside(box, CANVAS), `${where} leaves the canvas`);
    words.slice(index + 1).forEach((other) => {
      assert.ok(!isOverlapping(box, other.box), `${where} / ${other.label}`);
    });
    getObstacles(box).forEach((obstacle) => {
      assert.ok(!isOverlapping(box, obstacle), where);
    });
  });
}
