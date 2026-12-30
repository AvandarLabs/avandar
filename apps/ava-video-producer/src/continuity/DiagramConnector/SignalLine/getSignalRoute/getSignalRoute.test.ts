import assert from "node:assert/strict";
import test from "node:test";
import { CONTINUITY_STAGE } from "../../../continuityStage";
import { getLineFromPath } from "../lineLengthHelpers/lineLengthHelpers";
import { getSignalRoute } from "./getSignalRoute";
import type { LinePoint } from "../lineLengthHelpers/lineLengthHelpers";

const CARD = { x: 477, y: 542, width: 688, height: 234 };
const CONTROL = { x: 502, y: 285, width: 822, height: 56 };
const SIZE = { width: 24, height: 24 };
const LEFT = { ...SIZE, x: CARD.x - 12, y: 660 };
const RIGHT = { ...SIZE, x: CARD.x + CARD.width - 12, y: 660 };

function _drawRoute(
  options: Partial<Parameters<typeof getSignalRoute>[0]> = {},
): LinePoint[] {
  return getLineFromPath(
    getSignalRoute({
      source: CONTROL,
      port: LEFT,
      card: CARD,
      bend: 30,
      ...options,
    }),
  );
}

function _getSpan({
  line,
  axis,
}: Readonly<{ line: readonly LinePoint[]; axis: "x" | "y" }>): {
  least: number;
  most: number;
} {
  const places = line.map((point) => {
    return point[axis];
  });
  return { least: Math.min(...places), most: Math.max(...places) };
}

test("a line goes from the control's near edge to the near edge of the port", () => {
  const left = _drawRoute();
  assert.deepEqual(left[0], { x: 502, y: 313 });
  assert.deepEqual(left.at(-1), { x: 465, y: 672 });
  const right = _drawRoute({ port: RIGHT });
  assert.deepEqual(right[0], { x: 1324, y: 313 });
  assert.deepEqual(right.at(-1), { x: 1177, y: 672 });
});

test("a line passes the control's column on the port's side", () => {
  const left = _drawRoute();
  assert.deepEqual(_getSpan({ line: left, axis: "x" }), {
    least: 405,
    most: 502,
  });
  const right = _drawRoute({ port: RIGHT });
  assert.deepEqual(_getSpan({ line: right, axis: "x" }), {
    least: 1177,
    most: 1384,
  });
});

test("a line goes up to a port above its control", () => {
  const line = _drawRoute({
    source: { ...CONTROL, y: 700 },
    card: { ...CARD, y: 100 },
    port: { ...LEFT, y: 200 },
  });
  assert.deepEqual(line[0], { x: 502, y: 728 });
  assert.deepEqual(line.at(-1), { x: 465, y: 212 });
  assert.deepEqual(_getSpan({ line, axis: "y" }), { least: 212, most: 728 });
});

test("a line stays on the stage beside a control at its edge", () => {
  const near = _drawRoute({
    source: { x: 50, y: 100, width: 300, height: 40 },
    card: { ...CARD, x: 60 },
    port: { ...LEFT, x: 48 },
  });
  assert.equal(_getSpan({ line: near, axis: "x" }).least, 40);
  const far = _drawRoute({
    source: { x: 1200, y: 100, width: 380, height: 40 },
    card: { ...CARD, x: 860 },
    port: { ...RIGHT, x: 1536 },
  });
  assert.equal(_getSpan({ line: far, axis: "x" }).most, 1580);
});

[0, 20, 39].forEach((gap) => {
  test(`a line to a port ${gap} px from the edge of the stage never doubles back`, () => {
    const near = _drawRoute({
      source: { x: 100, y: 100, width: 300, height: 40 },
      card: { ...CARD, x: gap + 12 },
      port: { ...LEFT, x: gap },
    });
    const far = _drawRoute({
      source: { x: 1200, y: 100, width: 300, height: 40 },
      card: { ...CARD, x: CONTINUITY_STAGE.width - gap - 12 - CARD.width },
      port: { ...RIGHT, x: CONTINUITY_STAGE.width - gap - SIZE.width },
    });
    // How far each point is from the edge of the stage beside the port.
    const nearGaps = near.map(({ x }) => {
      return x;
    });
    const farGaps = far.map(({ x }) => {
      return CONTINUITY_STAGE.width - x;
    });
    [nearGaps, farGaps].forEach((gaps) => {
      assert.equal(gaps.at(-1), gap);
      assert.deepEqual(
        gaps,
        [...gaps].sort((first, second) => {
          return second - first;
        }),
      );
    });
  });
});

[0, 8, 30, 200].forEach((bend) => {
  test(`a bend of ${bend} gives round corners and no turn back`, () => {
    const line = _drawRoute({ bend });
    const heights = line.map(({ y }) => {
      return y;
    });
    assert.deepEqual(
      heights,
      [...heights].sort((first, second) => {
        return first - second;
      }),
    );
    // Two corners that touch share a point, which has no direction.
    const path = line.filter(({ x, y }, index) => {
      return x !== line[index - 1]?.x || y !== line[index - 1]?.y;
    });
    const turns = path.slice(2).map((point, index) => {
      const [first, second] = [path[index], path[index + 1]];
      const before = Math.atan2(second.y - first.y, second.x - first.x);
      const after = Math.atan2(point.y - second.y, point.x - second.x);
      return Math.abs(Math.sin((after - before) / 2));
    });
    assert.ok(Math.max(...turns) < 0.2, `a kink of ${Math.max(...turns)}`);
    assert.doesNotMatch(
      JSON.stringify(line),
      /null/,
      "every point is a number",
    );
  });
});

test("a port level with its control gets a line without a bend up or down", () => {
  const line = _drawRoute({
    source: { ...CONTROL, y: 644 },
    card: { ...CARD, x: 700, width: 465 },
    port: { ...LEFT, x: 688 },
  });
  assert.deepEqual(_getSpan({ line, axis: "y" }), { least: 672, most: 672 });
  assert.doesNotMatch(JSON.stringify(line), /null/);
});
