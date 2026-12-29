import assert from "node:assert/strict";
import test from "node:test";
import { getRouteShapeFromPoints } from "./getRouteShapeFromPoints";

/** Down 40, then 60 to the right. The arrowhead takes the last 12. */
const ELBOW = [
  { x: 100, y: 0 },
  { x: 100, y: 40 },
  { x: 160, y: 40 },
];

function _getShape(progress: number) {
  return getRouteShapeFromPoints({ points: ELBOW, strokeWidth: 8, progress });
}

test("the line ends where the arrowhead begins", () => {
  assert.equal(_getShape(1).line, "M100 0 L100 40 L148 40");
});

test("the second stroke starts early enough to close its corner", () => {
  assert.equal(_getShape(1).strokes, "M100 0 L100 40 M96 40 L148 40");
});

test("the tip is as far along the whole route as its progress", () => {
  assert.equal(_getShape(0).lineShare, 0);
  assert.equal(_getShape(0.44).lineShare, 0.5);
  assert.equal(_getShape(0.88).lineShare, 1);
  assert.equal(_getShape(0.88).head, undefined);
  assert.equal(_getShape(0.94).head, "M148 49 L154 40 L148 31 Z");
  assert.equal(_getShape(1).head, "M148 49 L160 40 L148 31 Z");
});

test("the drawn boxes hold the line up to its tip and nothing beyond", () => {
  assert.deepEqual(_getShape(0).drawnBoxes, []);
  assert.deepEqual(_getShape(0.2).drawnBoxes, [
    { x: 94, y: -6, width: 12, height: 26 },
  ]);
  assert.deepEqual(_getShape(0.5).drawnBoxes, [
    { x: 94, y: -6, width: 12, height: 46 },
    { x: 94, y: 34, width: 16, height: 12 },
  ]);
});
