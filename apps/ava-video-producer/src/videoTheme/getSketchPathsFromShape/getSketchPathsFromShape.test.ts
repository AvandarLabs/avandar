import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  getSketchPathsFromShape,
  type SketchShape,
} from "./getSketchPathsFromShape";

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
    "045b8964734cf797751b11059b257a9ef5b4dec5",
    "74cafb7b2a8303bf0c65c5bbfa2c78935a37e385",
    "e123793b9c3fc74fc346825f397fb0fac614a1e7",
    "5b7e20b255fcb43369a384b2c4035640dfe7a80a",
    "1643d965230c09c2adee1cb49b5c934acf79b2af",
  ],
  "5": [
    "a8e842993a45e4dc23b12cd4ae044452d4abe211",
    "62d1324062187c4c5c9a3f6c09820dada83a0c9d",
    "bfa44bd7070d417624475b169aacb7e6b9061ccf",
    "9d35510ccee6678380cdcb6fb0e7187230db3d77",
    "ee209bb7b781052023674037b63bfdf5adcdfedc",
  ],
  "17": [
    "f56e83a55b3fdcc0cd0c2d08e73ef74738674ddd",
    "a359b44f578a89fa9ecc8597ffbeba94c522dea4",
    "30bddbbbf3a9f6b76b8141a3ebd173c46c919ff8",
    "c81917f86cd24f43f8cf036ca175fca7cbb1bd91",
    "5f540ccf5f36025b253cc945ee8c489faa573080",
  ],
  "17.5": [
    "f56e83a55b3fdcc0cd0c2d08e73ef74738674ddd",
    "a359b44f578a89fa9ecc8597ffbeba94c522dea4",
    "30bddbbbf3a9f6b76b8141a3ebd173c46c919ff8",
    "c81917f86cd24f43f8cf036ca175fca7cbb1bd91",
    "5f540ccf5f36025b253cc945ee8c489faa573080",
  ],
  "-3.5": [
    "53bc5b48e070e50d3454e554dba982aacfdfe0df",
    "546e9b17da10681e6df291e675d8e5a1f9b138ba",
    "d1e5297b5dbeb5847164de0f038fc76ae4e94522",
    "db8afc50b9ce5711142c95a0761cc92b2db481e9",
    "d72e2b022bc544aae739022c94c39674d04d8434",
  ],
};

/**
 * A digest of every path drawn for one shape with one seed. Coordinates are
 * rounded first, because processors can differ in the last digits.
 */
function _getPathHash({
  shape,
  seed,
}: Readonly<{ shape: SketchShape; seed: number }>): string {
  const paths = getSketchPathsFromShape({
    shape,
    profile: { ...PROFILE, seed },
    paint: { ...PAINT, fill: "#65d6ad" },
  });
  const rounded = JSON.stringify(paths).replace(
    /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g,
    (coordinate) => {
      return Number(coordinate).toFixed(6);
    },
  );
  return createHash("sha1").update(rounded).digest("hex");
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
