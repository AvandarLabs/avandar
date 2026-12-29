/** What the marks stand for: the same mass, split where it is told to. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getSeenWidth } from "./getSeenWidth";
import {
  getMarkedShapes,
  getReachAtX,
  type PaintedShape,
  type Point,
} from "./SedimentPaint";
import {
  drawSediment,
  getFrames,
  getHillY,
  getSedimentFacts,
  INPUTS,
} from "./sedimentStage";
import type { Input } from "../ContourSedimentRetention.schema";

const KINDS = ["vegetated-strip", "stone-bund"] as const;

function _withKind({
  input,
  kind,
}: Readonly<{ input: Input; kind: (typeof KINDS)[number] }>): Input {
  return { ...input, intervention: { ...input.intervention, kind } };
}

/** The area inside a closed outline. */
function _getArea({ outlines: [outline] }: PaintedShape): number {
  return Math.abs(
    outline.reduce((sum, from, index) => {
      const to = outline[(index + 1) % outline.length];
      return sum + (from.x * to.y - to.x * from.y) / 2;
    }, 0),
  );
}

test("the split keeps the mass of the load it came from", () => {
  Object.entries(INPUTS).forEach(([name, input]) => {
    const { mobilizedKg, retainedKg } = input.sediment;
    const load = _getArea(getSedimentFacts({ frame: 0, input }).sediment[0]);
    getFrames({ from: 60, to: 150, step: 6 }).forEach((frame) => {
      const { drawn, sediment } = getSedimentFacts({ frame, input });
      const total = sediment.map(_getArea).reduce((sum, area) => {
        return sum + area;
      }, 0);
      const context = `${name} f${frame}`;
      assert.ok(Math.abs(total / load - 1) < 1e-6, `${context}: ${total}`);
      const [retained] = getMarkedShapes({
        frame: drawn,
        marker: "data-retained-ribbon",
      });
      if (frame === 150 && retainedKg > 0) {
        const share = _getArea(retained) / load;
        assert.ok(
          Math.abs(share - retainedKg / mobilizedKg) < 1e-9,
          `${context}: ${share}`,
        );
      }
    });
  });
});

test("a very small share still leaves its own mark", () => {
  const retained = getSedimentFacts({
    frame: 150,
    input: INPUTS["a very small retained share"],
  }).retained;
  assert.ok(retained);
  assert.equal(retained.right, 510);
  assert.ok(Math.abs(retained.right - retained.left - 160 / 800) < 1e-9);
  const exported = getSedimentFacts({
    frame: 150,
    input: INPUTS["a very small exported share"],
  }).exported;
  assert.ok(exported && exported.left > 750);
});

test("the kind of treatment changes its shape and nothing about the sediment", () => {
  ["default", "vegetated-strip-0-true", "vegetated-strip-8-true"].forEach(
    (name) => {
      getFrames({ from: 0, to: 150, step: 5 }).forEach((frame) => {
        const [strip, bund] = KINDS.map((kind) => {
          return getSedimentFacts({
            frame,
            input: _withKind({ input: INPUTS[name], kind }),
          });
        });
        assert.deepEqual(strip.sediment, bund.sediment, `${name} f${frame}`);
        assert.deepEqual(strip.labels, bund.labels, `${name} f${frame}`);
      });
    },
  );
});

/** How high a treatment stands over the hill, every few units across it. */
function _getSkyline(shapes: readonly PaintedShape[]): number[] {
  return getFrames({ from: 511, to: 533, step: 2 }).map((x) => {
    const tops = shapes.flatMap((shape) => {
      const reach = getReachAtX({ shape, x });
      return reach ? [reach.top] : [];
    });
    return getHillY(x) - Math.min(...tops);
  });
}

/** Where a treatment's body meets the line of the hill. */
function _getContact(shapes: readonly PaintedShape[]): number[] {
  const crossings = shapes.flatMap(prop("outlines")).flatMap((outline) => {
    return outline.slice(1).flatMap((to, index) => {
      const from = outline[index];
      const [first, second] = [from, to].map(({ x, y }: Point) => {
        return y - getHillY(x);
      });
      return first * second > 0 || first === second
        ? []
        : [from.x + (first / (first - second)) * (to.x - from.x)];
    });
  });
  return [Math.min(...crossings), Math.max(...crossings)];
}

test("both treatments meet the slope alike and stand on it differently", () => {
  const [strip, bund] = KINDS.map((kind) => {
    const { drawn } = getSedimentFacts({
      frame: 150,
      input: _withKind({ input: INPUTS.default, kind }),
    });
    return getMarkedShapes({ frame: drawn, marker: "data-treatment" });
  });
  [strip, bund].forEach((shapes) => {
    const [left, right] = _getContact(shapes);
    assert.ok(Math.abs(left - 510) < 1e-6, `left ${left}`);
    assert.ok(Math.abs(right - 534) < 1e-6, `right ${right}`);
  });
  const differences = _getSkyline(strip).map((height, index) => {
    return Math.abs(height - _getSkyline(bund)[index]);
  });
  assert.ok(
    differences.filter((difference) => {
      return difference > 4;
    }).length >= 4,
    `skylines differ by ${differences.map(Math.round)}`,
  );
});

test("the tray toggle changes the tray and nothing else", () => {
  ["stone-bund-0", "vegetated-strip-8"].forEach((name) => {
    getFrames({ from: 0, to: 175, step: 7 }).forEach((frame) => {
      const [shown, hidden] = [true, false].map((showExportTray) => {
        const input = INPUTS[`${name}-${showExportTray}`];
        const facts = getSedimentFacts({ frame, input });
        return {
          trays: getMarkedShapes({
            frame: facts.drawn,
            marker: "data-export-tray",
          }),
          rest: facts.drawn.shapes.filter(({ markers }) => {
            return !("data-export-tray" in markers);
          }),
          texts: facts.labels,
        };
      });
      assert.ok(shown.trays.length > 0, `${name} f${frame}`);
      assert.equal(hidden.trays.length, 0, `${name} f${frame}`);
      assert.deepEqual(shown.rest, hidden.rest, `${name} f${frame}`);
      assert.deepEqual(shown.texts, hidden.texts, `${name} f${frame}`);
    });
  });
});

test("the exported sediment comes to rest inside the tray", () => {
  const { drawn, exported } = getSedimentFacts({
    frame: 150,
    input: INPUTS["stone-bund-0-true"],
  });
  const [tray] = getMarkedShapes({ frame: drawn, marker: "data-export-tray" });
  assert.ok(exported);
  assert.ok(exported.left > tray.left && exported.right < tray.right);
  assert.ok(exported.top > tray.top && exported.bottom <= tray.bottom);
  // No wall of the tray runs through the sediment.
  const wallTops = [exported.left, exported.right].map((x) => {
    return getReachAtX({ shape: tray, x })?.top;
  });
  assert.deepEqual(
    wallTops,
    [tray.top, tray.top].map((top) => {
      return top - tray.halfStroke;
    }),
  );
});

/** Splits whose smaller part is far thinner than any line. */
const SLIVERS = [
  { name: "a very small retained share", marker: "data-retained-ribbon" },
  { name: "a very small exported share", marker: "data-exported-ribbon" },
];
/** The least width a viewer can find without looking for it. */
const LEAST_SEEN = 1.2;

SLIVERS.forEach(({ name, marker }) => {
  [
    "classic",
    "avandar",
    "heavy-lines",
    "wildest-lines",
    "widest-strokes",
    "widest-rough-strokes",
    "thinnest-strokes",
  ].forEach((themeName) => {
    test(`${name} stays in sight to the end: ${themeName}`, () => {
      const frames = getFrames({ from: 84, to: 167 }).filter((frame) => {
        return frame < 113 || frame === 150 || frame === 167;
      });
      frames.forEach((frame) => {
        const input = INPUTS[name];
        const { drawn } = getSedimentFacts({ frame, input, themeName });
        const [ribbon] = getMarkedShapes({ frame: drawn, marker });
        assert.ok(ribbon, `f${frame}: nothing drawn`);
        const seen = getSeenWidth({
          frame: drawn,
          marker,
          y: (ribbon.top + ribbon.bottom) / 2,
          from: ribbon.left - 6,
          to: ribbon.right + 6,
        });
        assert.ok(seen >= LEAST_SEEN, `f${frame}: ${seen} units in sight`);
      });
    });
  });
});

test("the steward works at the slope's edge until the treatment is seated", () => {
  getFrames({ from: 0, to: 55 }).forEach((frame) => {
    const { drawn } = getSedimentFacts({ frame, input: INPUTS.default });
    getMarkedShapes({ frame: drawn, marker: "data-steward-body" }).forEach(
      ({ outlines }) => {
        const feet = outlines
          .flat()
          .map(({ x, y }) => {
            return y - getHillY(x);
          })
          .sort((first, second) => {
            return second - first;
          });
        assert.ok(
          Math.abs(feet[0]) < 1.5,
          `f${frame}: ${feet[0]} off the hill`,
        );
      },
    );
  });
  assert.notEqual(drawSediment({ frame: 30 }), drawSediment({ frame: 45 }));
});

test("the steward steps back once and then keeps watching from there", () => {
  const poses = getFrames({ from: 55, to: 150, step: 0.5 }).map((frame) => {
    const { head, hand, retained } = getSedimentFacts({
      frame,
      input: INPUTS.default,
    });
    assert.ok(head && hand);
    return { frame, head, hand, retained };
  });
  const rest = poses[poses.length - 1];
  assert.ok(rest.hand.x > rest.head.x, "the hand points at the deposit");
  poses.slice(1).forEach(({ frame, head, retained }, index) => {
    const before = poses[index].head;
    assert.ok(head.x <= before.x + 1e-9, `f${frame}: they turn back`);
    assert.ok(
      Math.hypot(head.x - before.x, head.y - before.y) < 14,
      `f${frame}: they jump from ${before.x} to ${head.x}`,
    );
    if (retained) {
      assert.deepEqual(head, rest.head, `f${frame}: they still walk`);
    }
  });
});

test("the treatment is carried clear of the hill and only then let into it", () => {
  const depths = getFrames({ from: 0, to: 55, step: 0.5 }).map((frame) => {
    const { treatment } = getSedimentFacts({ frame, input: INPUTS.default });
    // The planted strip's foot runs parallel to the slope.
    return treatment.bottom - getHillY(treatment.right);
  });
  const entered = depths.findIndex((depth) => {
    return depth > 0;
  });
  assert.ok(entered > 80, `the foot enters the hill at step ${entered}`);
  depths.slice(entered).forEach((depth, index) => {
    assert.ok(depth >= depths[entered + index - 1], `lifted again at ${index}`);
  });
  assert.ok(depths[depths.length - 1] > 10, "the treatment is not let in");
});

test("the deposit lies on the slope all along", () => {
  getFrames({ from: 77, to: 120 }).forEach((frame) => {
    const { drawn } = getSedimentFacts({ frame, input: INPUTS.default });
    getMarkedShapes({ frame: drawn, marker: "data-retained-ribbon" }).forEach(
      (ribbon) => {
        [ribbon.left, (ribbon.left + ribbon.right) / 2, ribbon.right].forEach(
          (x) => {
            const bottom = getReachAtX({ shape: ribbon, x })?.bottom ?? 0;
            const gap = getHillY(x) - bottom;
            assert.ok(gap >= 0 && gap < 2, `f${frame}: ${gap} over the slope`);
          },
        );
      },
    );
  });
});

test("the sediment parts and settles without a jump", () => {
  ["default", "stone-bund-0-true", "vegetated-strip-8-true"].forEach((name) => {
    const input = INPUTS[name];
    const ends = getFrames({ from: 55, to: 112, step: 0.25 }).map((frame) => {
      const { sediment, retained } = getSedimentFacts({ frame, input });
      return {
        frame,
        left: Math.min(...sediment.map(prop("left"))),
        right: Math.max(...sediment.map(prop("right"))),
        face: retained?.right,
      };
    });
    ends.slice(1).forEach(({ frame, left, right, face }, index) => {
      const before = ends[index];
      const steps = [
        left - before.left,
        right - before.right,
        face === undefined || before.face === undefined
          ? 0
          : face - before.face,
      ];
      // A quarter of the fastest frame of the run, with some room.
      assert.ok(Math.max(...steps) < 7, `${name} f${frame}: ${steps}`);
    });
  });
});
