import assert from "node:assert/strict";
import test from "node:test";
import { getClearLabelPlaces } from "./getClearLabelPlaces";

const AREA = { left: 0, top: 0, right: 200, bottom: 200 };
const SIZE = { halfWidth: 10, halfHeight: 8 };
const REACHES = Array.from({ length: 20 }, (_, step) => {
  return 20 + step * 5;
});
const EMPTY = { marks: [], lines: [], boxes: [], area: AREA, reaches: REACHES };
const CENTER = { x: 100, y: 100 };

function _getBox({ x, y }: Readonly<{ x: number; y: number }>) {
  return { left: x - 10, top: y - 8, right: x + 10, bottom: y + 8 };
}

test("a label with nothing around it stands right above its point", () => {
  assert.deepEqual(
    getClearLabelPlaces({ ...EMPTY, labels: [{ ...CENTER, ...SIZE }] }),
    [{ x: 100, y: 80, reach: 20, isClear: true }],
  );
});

test("a label keeps off lines, other marks and taken boxes", () => {
  const lines = [[CENTER, { x: 100, y: 0 }]] as const;
  const [off] = getClearLabelPlaces({
    ...EMPTY,
    lines,
    labels: [{ ...CENTER, ...SIZE }],
  });
  assert.ok(off.isClear);
  assert.ok(Math.abs(off.x - 100) > 10, "the upright line is not touched");
  const mark = { x: 100, y: 75, radius: 9 };
  const [away] = getClearLabelPlaces({
    ...EMPTY,
    marks: [mark],
    labels: [{ ...CENTER, ...SIZE }],
  });
  const box = _getBox(away);
  const gap = Math.hypot(
    Math.max(box.left - mark.x, mark.x - box.right, 0),
    Math.max(box.top - mark.y, mark.y - box.bottom, 0),
  );
  assert.ok(away.isClear && gap >= mark.radius, `${gap}`);
  const [beside] = getClearLabelPlaces({
    ...EMPTY,
    boxes: [{ left: 0, top: 0, right: 200, bottom: 95 }],
    labels: [{ ...CENTER, ...SIZE }],
  });
  assert.ok(beside.isClear && _getBox(beside).top >= 95);
});

test("labels of points on one place all get a place of their own", () => {
  const labels = Array.from({ length: 6 }, () => {
    return { ...CENTER, ...SIZE };
  });
  const places = getClearLabelPlaces({ ...EMPTY, labels });
  places.forEach((place, index) => {
    assert.ok(place.isClear);
    const box = _getBox(place);
    places.slice(index + 1).forEach((other) => {
      const otherBox = _getBox(other);
      assert.ok(
        box.left >= otherBox.right ||
          otherBox.left >= box.right ||
          box.top >= otherBox.bottom ||
          otherBox.top >= box.bottom,
      );
    });
  });
});

test("the line that leads to a far label is kept free as well", () => {
  const labels = [
    { ...CENTER, ...SIZE },
    { ...CENTER, ...SIZE },
  ];
  const [first, second] = getClearLabelPlaces({
    ...EMPTY,
    labels,
    reaches: [60, 30],
    leaderReach: 40,
  });
  assert.equal(first.reach, 60);
  const share = 30 / 60;
  const onLeader = {
    x: 100 + (first.x - 100) * share,
    y: 100 + (first.y - 100) * share,
  };
  assert.ok(second.isClear);
  assert.ok(Math.hypot(second.x - onLeader.x, second.y - onLeader.y) > 8);
});

test("without a free place the best one is given, and said not to be clear", () => {
  const [place] = getClearLabelPlaces({
    ...EMPTY,
    boxes: [AREA],
    labels: [{ ...CENTER, ...SIZE }],
  });
  assert.equal(place.isClear, false);
  assert.equal(place.reach, 20);
  // Not even a place in the area: right on its point, and not clear.
  const [none] = getClearLabelPlaces({
    ...EMPTY,
    area: { left: 0, top: 0, right: 5, bottom: 5 },
    labels: [{ ...CENTER, ...SIZE }],
  });
  assert.deepEqual(none, { ...CENTER, reach: 0, isClear: false });
});

test("a label never leaves the area", () => {
  const corners = [
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { x: 200, y: 200 },
    { x: 0, y: 200 },
  ];
  const labels = corners.map((corner) => {
    return { ...corner, ...SIZE };
  });
  getClearLabelPlaces({ ...EMPTY, labels }).forEach((place) => {
    const box = _getBox(place);
    assert.ok(box.left >= 0 && box.top >= 0);
    assert.ok(box.right <= 200 && box.bottom <= 200);
  });
});
