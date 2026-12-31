import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getMapBadgePlaces } from "./getMapBadgePlaces";

type Point = { x: number; y: number };
type Options = Parameters<typeof getMapBadgePlaces>[0];

const AREA = { x: 60, y: 150, width: 500, height: 300 };
const RADIUS = 12;
const DOT = 3;
/** Two areas side by side, with a shared border at x 300. */
const BORDERS = [
  [
    { x: 80, y: 170 },
    { x: 300, y: 170 },
    { x: 300, y: 430 },
    { x: 80, y: 430 },
  ],
  [
    { x: 300, y: 170 },
    { x: 540, y: 170 },
    { x: 540, y: 430 },
    { x: 300, y: 430 },
  ],
];

function _getPlaces(options: Partial<Options> & Pick<Options, "points">) {
  return getMapBadgePlaces({
    area: AREA,
    borders: BORDERS,
    badgeRadius: RADIUS,
    pointRadius: DOT,
    ...options,
  });
}

function _getGap([one, other]: readonly [Point, Point]): number {
  return Math.hypot(one.x - other.x, one.y - other.y);
}

/** Points scattered over the area, the same ones for the same seed. */
function _makePoints(seed: number): Point[] {
  const values = Array.from({ length: 24 }).reduce<number[]>((all) => {
    return [...all, ((all.at(-1) ?? seed) * 16807) % 2147483647];
  }, []);
  return Array.from({ length: 12 }, (_, index) => {
    const [across, down] = [values[2 * index], values[2 * index + 1]];
    return {
      x: AREA.x + 10 + (across / 2147483647) * 480,
      y: AREA.y + 10 + (down / 2147483647) * 280,
    };
  });
}

function _assertClear(points: readonly Point[]): void {
  const { badges } = _getPlaces({ points });
  const where = JSON.stringify(points);
  assert.equal(badges.length, points.length);
  badges.forEach((badge, index) => {
    assert.ok(badge.x - RADIUS >= AREA.x && badge.y - RADIUS >= AREA.y, where);
    assert.ok(badge.x + RADIUS <= AREA.x + AREA.width, where);
    assert.ok(badge.y + RADIUS <= AREA.y + AREA.height, where);
    points.forEach((point) => {
      assert.ok(_getGap([badge, point]) >= RADIUS + DOT, where);
    });
    badges.slice(index + 1).forEach((other) => {
      assert.ok(_getGap([badge, other]) >= 2 * RADIUS, where);
    });
  });
}

test("a badge stands right beside its point and in the same area", () => {
  const { badges, leaders } = _getPlaces({
    points: [
      { x: 200, y: 300 },
      { x: 296, y: 300 },
    ],
  });
  assert.ok(_getGap([badges[0], { x: 200, y: 300 }]) <= RADIUS + DOT + 6);
  assert.ok(badges[1].x + RADIUS < 300, "left of the border like its point");
  assert.deepEqual(leaders, [
    { from: { x: 200, y: 300 }, to: badges[0], crossesBorder: false },
    { from: { x: 296, y: 300 }, to: badges[1], crossesBorder: false },
  ]);
});

test("scattered points and their badges never cover each other", () => {
  Array.from({ length: 60 }, (_, index) => {
    _assertClear(_makePoints(index + 1));
  });
});

test("points in the corners and close together keep their badges apart", () => {
  const corner = Array.from({ length: 12 }, (_, index) => {
    return { x: 64 + (index % 4) * 7, y: 154 + Math.floor(index / 4) * 7 };
  });
  _assertClear(corner);
  _assertClear([
    { x: 60, y: 150 },
    { x: 560, y: 150 },
    { x: 60, y: 450 },
    { x: 560, y: 450 },
  ]);
});

test("records on one point share a line and stand together, each apart", () => {
  const points = Array.from({ length: 12 }, () => {
    return { x: 310, y: 288 };
  });
  _assertClear(points);
  const { badges, leaders } = _getPlaces({ points });
  assert.equal(leaders.length, 1);
  assert.ok(badges.includes(leaders[0].to));
  const across = badges.map(prop("x"));
  assert.ok(Math.max(...across) - Math.min(...across) < 4 * 2 * RADIUS + 12);
});

test("no line runs over another record's point or badge while there is room", () => {
  Array.from({ length: 60 }, (_, index) => {
    const points = _makePoints(index + 1);
    const { badges, leaders } = _getPlaces({ points });
    leaders.forEach(({ from, to }) => {
      Array.from({ length: 21 }, (_step, step) => {
        const t = step / 20;
        const on = {
          x: from.x + t * (to.x - from.x),
          y: from.y + t * (to.y - from.y),
        };
        badges.forEach((badge) => {
          const isOwn = badge === to;
          assert.ok(
            isOwn || _getGap([on, badge]) >= RADIUS,
            `seed ${index + 1}`,
          );
        });
      });
    });
  });
});

test("an area too small for the badges of a point is named as the problem", () => {
  const point = { x: 70, y: 160 };
  [
    { points: [point], area: { ...AREA, width: 2 * RADIUS - 1 } },
    { points: [point, point], area: { ...AREA, width: 4 * RADIUS - 1 } },
  ].forEach((options) => {
    assert.throws(() => {
      return _getPlaces(options);
    }, /^Error: No badge fits inside the map area$/);
  });
});

test("a point in an area without room says that its line crosses the border", () => {
  const borders = [
    [
      { x: 200, y: 200 },
      { x: 212, y: 200 },
      { x: 212, y: 212 },
      { x: 200, y: 212 },
    ],
  ];
  const { leaders } = _getPlaces({ borders, points: [{ x: 206, y: 206 }] });
  assert.equal(leaders[0].crossesBorder, true);
});
