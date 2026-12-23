import assert from "node:assert/strict";
import test from "node:test";
import { getSketchPathsFromShape } from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import { getSteadySketchProfile } from "../getSteadySketchProfile";
import type { SketchShape } from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";

const PAINT = { stroke: "#fff", strokeWidth: 6, fill: "none" };
const WILDEST = { roughness: 3, bowing: 10, seed: 5, randomness: 10 };
const GENTLE = { roughness: 0.4, bowing: 0.5, seed: 5, randomness: 1 };
const BOX = { x: 300, y: 198, width: 180, height: 354 };

/** Every number of a shape's hand-drawn path. */
function _getCoordinates({
  shape,
  profile,
}: Readonly<{ shape: SketchShape; profile: typeof WILDEST }>): number[] {
  return getSketchPathsFromShape({ shape, profile, paint: PAINT }).flatMap(
    ({ d }) => {
      return d
        .split(/[\sA-Z,]+/)
        .filter(Boolean)
        .map(Number);
    },
  );
}

function _getBounds(
  coordinates: readonly number[],
): Record<"left" | "right" | "top" | "bottom", number> {
  const xs = coordinates.filter((_, index) => {
    return index % 2 === 0;
  });
  const ys = coordinates.filter((_, index) => {
    return index % 2 === 1;
  });
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

test("the wildest outline of a tall box stays within two units of its edge", () => {
  const shape = { kind: "rect", ...BOX } as const;
  const wild = _getBounds(_getCoordinates({ shape, profile: WILDEST }));
  assert.ok(wild.bottom > BOX.y + BOX.height + 100, "the sketch strays far");
  const profile = getSteadySketchProfile({
    shape,
    profile: WILDEST,
    paint: PAINT,
  });
  const { left, right, top, bottom } = _getBounds(
    _getCoordinates({ shape, profile }),
  );
  assert.ok(left >= BOX.x - 2 && right <= BOX.x + BOX.width + 2);
  assert.ok(top >= BOX.y - 2 && bottom <= BOX.y + BOX.height + 2);
});

test("a long line and a small ring stray no more than a box does", () => {
  const shapes: Array<{
    shape: SketchShape;
    edge: ReturnType<typeof _getBounds>;
  }> = [
    {
      shape: { kind: "path", d: "M36 556 H294" },
      edge: { left: 36, right: 294, top: 556, bottom: 556 },
    },
    {
      shape: { kind: "circle", cx: 144, cy: 252, r: 5 },
      edge: { left: 139, right: 149, top: 247, bottom: 257 },
    },
  ];
  shapes.forEach(({ shape, edge }) => {
    const profile = getSteadySketchProfile({
      shape,
      profile: WILDEST,
      paint: PAINT,
    });
    const { left, right, top, bottom } = _getBounds(
      _getCoordinates({ shape, profile }),
    );
    assert.ok(left >= edge.left - 2 && right <= edge.right + 2, shape.kind);
    assert.ok(top >= edge.top - 2 && bottom <= edge.bottom + 2, shape.kind);
  });
});

test("a line that already stays close keeps the theme's own profile", () => {
  const shape = { kind: "rect", ...BOX } as const;
  const options = { shape, profile: GENTLE, paint: PAINT };
  assert.equal(getSteadySketchProfile(options), GENTLE);
});
