import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "./getDrawnStockPaintFromMarkup";

const MARKUP =
  '<svg viewBox="0 0 960 600" width="1920" height="1200">' +
  '<rect data-box="a" x="10" y="20" width="100" height="40"></rect>' +
  '<g opacity="0"><rect data-box="hidden" x="0" y="0" width="5" height="5"></rect></g>' +
  '<text aria-label="Two lines" x="20" y="40" font-family="Arial" font-size="10">' +
  '<tspan x="20" y="40">Two</tspan><tspan x="20" y="53">lines</tspan></text>' +
  "</svg>";

test("groups a text element's lines into one envelope in canvas units", () => {
  const { texts } = getDrawnStockPaintFromMarkup(MARKUP);
  assert.equal(texts.length, 1);
  assert.equal(texts[0].label, "Two lines");
  assert.equal(texts[0].top, 30);
  assert.equal(texts[0].bottom, 56);
  assert.equal(texts[0].left, 20);
});

test("keeps visible rectangles and leaves out paint at opacity 0", () => {
  const { rects } = getDrawnStockPaintFromMarkup(MARKUP);
  assert.deepEqual(
    rects.map((rect) => {
      return [rect.attributes["data-box"], rect.left, rect.top, rect.right];
    }),
    [["a", 10, 20, 110]],
  );
});

test("drops only the root viewport and still refuses a nested one", () => {
  const nested =
    '<svg viewBox="0 0 960 600" width="1920" height="1200">' +
    '<svg x="10" y="10" width="100" height="100">' +
    '<rect data-box="a" x="0" y="0" width="5" height="5"></rect></svg></svg>';
  assert.throws(() => {
    return getDrawnStockPaintFromMarkup(nested);
  }, /Unsupported SVG viewport/);
});
