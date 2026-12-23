import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  getSketchPathsFromShape,
  type SketchShape,
} from "../getSketchPathsFromShape/getSketchPathsFromShape";

const PROFILE = { roughness: 1.5, bowing: 1, seed: 17, randomness: 3 };
const PAINT = { stroke: "#2a404e", strokeWidth: 1.5 };
const CIRCLE = { kind: "circle", cx: 100, cy: 100, r: 26 } as const;
/** One shape of each kind, filled so its fill outline is sketched too. */
const SHAPES: readonly SketchShape[] = [
  { kind: "rect", x: 20, y: 30, width: 140, height: 60 },
  { kind: "circle", cx: 90, cy: 80, r: 40 },
  { kind: "ellipse", cx: 90, cy: 80, rx: 60, ry: 30 },
  { kind: "line", x1: 10, y1: 20, x2: 180, y2: 90 },
  { kind: "path", d: "M10 10 H120 C140 40 90 70 60 90 Z" },
];

/**
 * The digest of each of `SHAPES`, in order, under seeds a theme may name. A
 * seed's fraction is dropped, so 17.5 draws what 17 does.
 */
const RECORDED = {
  "4": [
    "955e73877d6844eb0973f8608b4b424d5d48d820",
    "3aa843eef41b78189d1e2ccddfcf645eab6b315a",
    "7a4b7615bfd952fd22a7457f24f1ffacbf5bbac5",
    "8837323f457de5a5937c943b123eb311cb82f866",
    "ebb23d434e463ee534f6b78a2db9c6033c7a0b3e",
  ],
  "5": [
    "ff83f0f690fdf2cd85c7e70c63b38997102d1d29",
    "b35bbabc1a715592a00e3db79834d7184fc3dcb3",
    "8bcf092ca19e0d405b2e130ba513ea9cf13e0c2d",
    "131f5641d66de712f3e5858e160a2d58a16e3731",
    "44f8a01c9b6a57b73232ff1580e554518e0af04b",
  ],
  "17": [
    "f8789bcd7f40df5559294036af8d5e1e73ac9a03",
    "30d34e90e33b45720e117e4b291a6c90c5acdb49",
    "6fc5e0cf1fde48b6b7f48817624906a627db49b8",
    "f9cf390b8e82078040d61204b571a713365cb348",
    "cce511cb30943b6e3c3afe4802b65f727bb39568",
  ],
  "17.5": [
    "f8789bcd7f40df5559294036af8d5e1e73ac9a03",
    "30d34e90e33b45720e117e4b291a6c90c5acdb49",
    "6fc5e0cf1fde48b6b7f48817624906a627db49b8",
    "f9cf390b8e82078040d61204b571a713365cb348",
    "cce511cb30943b6e3c3afe4802b65f727bb39568",
  ],
  "-3.5": [
    "c604e42438426c3b2ae65df6886b5a14844e8d96",
    "84b456804409f0ab2be9749f1521340f91252808",
    "124cbbebad922467a18df904fefb982539cb9607",
    "462f01306a998dfe27d76826df00c271520075c9",
    "989fa80788571078701e6c21ec79a4abb2b913c6",
  ],
};

/** A digest of every path drawn for one shape with one seed. */
function _getPathHash({
  shape,
  seed,
}: Readonly<{ shape: SketchShape; seed: number }>): string {
  const paths = getSketchPathsFromShape({
    shape,
    profile: { ...PROFILE, seed },
    paint: { ...PAINT, fill: "#65d6ad" },
  });
  return createHash("sha1").update(JSON.stringify(paths)).digest("hex");
}

test("a smooth profile draws no sketch paths", () => {
  assert.deepEqual(
    getSketchPathsFromShape({
      shape: CIRCLE,
      profile: { ...PROFILE, roughness: 0 },
      paint: PAINT,
    }),
    [],
  );
});
test("the same shape, profile, and paint reuse one computed result", () => {
  assert.equal(
    getSketchPathsFromShape({
      shape: CIRCLE,
      profile: PROFILE,
      paint: PAINT,
    }),
    getSketchPathsFromShape({
      shape: CIRCLE,
      profile: PROFILE,
      paint: PAINT,
    }),
  );
});
test("the seed fixes the wobble", () => {
  const first = getSketchPathsFromShape({
    shape: CIRCLE,
    profile: PROFILE,
    paint: PAINT,
  });
  const reseeded = getSketchPathsFromShape({
    shape: CIRCLE,
    profile: { ...PROFILE, seed: 18 },
    paint: PAINT,
  });
  assert.notDeepEqual(first, reseeded);
});

SHAPES.forEach((shape) => {
  test(`a sketched ${shape.kind} never reads a random number, whatever the seed`, (context) => {
    // Paths are cached, so drawing twice in one process cannot show a
    // difference. Reading a random number can.
    context.mock.method(Math, "random", () => {
      throw new Error("the sketch read Math.random");
    });
    [0, 0.5, -0.5, 2 ** 32, 17].forEach((seed) => {
      assert.doesNotThrow(() => {
        _getPathHash({ shape, seed });
      }, `seed ${seed}`);
    });
  });
});

test("a seed that names a wobble keeps drawing that wobble", () => {
  assert.deepEqual(
    Object.fromEntries(
      [4, 17, 5, 17.5, -3.5].map((seed) => {
        return [
          seed,
          SHAPES.map((shape) => {
            return _getPathHash({ shape, seed });
          }),
        ];
      }),
    ),
    RECORDED,
  );
});

test("seeds that draw the same wobble are still remembered apart", () => {
  const [whole, fractional] = [17, 17.5].map((seed) => {
    return getSketchPathsFromShape({
      shape: CIRCLE,
      profile: { ...PROFILE, seed },
      paint: PAINT,
    });
  });
  assert.deepEqual(whole, fractional);
  // The same array would mean one profile was answered from the other's
  // entry, so no test here could tell what a fractional seed really draws.
  assert.notEqual(whole, fractional);
});
