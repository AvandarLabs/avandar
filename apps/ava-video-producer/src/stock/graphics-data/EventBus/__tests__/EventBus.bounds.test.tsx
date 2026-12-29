import assert from "node:assert/strict";
import test from "node:test";
import {
  BLURRED_HALO,
  getCutPaint,
  getFaintArrivals,
  getMeetingTexts,
  makeTrackedExtremes,
  MOTION_ROWS,
} from "../../DataPipeline/__tests__/stockBounds";
import {
  getQuarterFrames,
  makeClassicExtreme,
  THEME_ROWS,
} from "../../DataPipeline/__tests__/stockDrawing";
import { getOutlinesFromElement } from "../../SourceMerge/__tests__/paintOutlines";
import { BUS_INPUTS, readBus } from "./busDrawing";
import type { StockDrawing } from "../../DataPipeline/__tests__/stockDrawing";

/** How far a hand-drawn outline strays, on top of half its width. */
const STRAY = 1.5;
/** Frames near both ends of each producer's trip, and some on the way. */
const TRIPS = [
  [40, 63],
  [97, 116],
  [117, 136],
].map(([from, to]) => {
  return [
    ...getQuarterFrames(from, from + 1),
    from + 4,
    to - 6,
    ...getQuarterFrames(to - 2, to),
  ];
});

/** The ways a browser may paint the curves of a path. */
const READINGS = ["curved", "straight"] as const;
type Reading = (typeof READINGS)[number];

/**
 * The painted lines of a box, read from the markup. Chromium strokes a curve
 * that bends less than about 0.2% of its length as one straight line, which
 * moves the long edges of the bus by up to half a unit. So each path is also
 * read with every curve replaced by a line to its end.
 */
function _getLines({
  shape,
  reading,
}: Readonly<{ shape: Element; reading: Reading }>): Element[] {
  if (shape.matches("rect")) {
    return [shape];
  }
  return Array.from(
    shape.querySelectorAll('path[stroke]:not([stroke="none"])'),
  ).map((path) => {
    const line = path.cloneNode() as Element;
    const pathData = path.getAttribute("d")!;
    line.setAttribute(
      "d",
      reading === "curved"
        ? pathData
        : pathData.replace(/C(?:[^A-Za-z]*,){2}/gu, "L"),
    );
    return line;
  });
}

/** The painted edge of a box straight above or below one place. */
function _getEdgeAt({
  lines,
  x,
  side,
}: Readonly<{
  lines: readonly Element[];
  x: number;
  side: "top" | "bottom";
}>): number {
  const crossings = lines.flatMap((line) => {
    const half = Number(line.getAttribute("stroke-width")) / 2;
    const outlines = getOutlinesFromElement({
      element: line,
      offset: { x: 0, y: 0 },
    });
    return outlines.flatMap(({ points }) => {
      return points.slice(1).flatMap((end, index) => {
        const start = points[index];
        const isCrossed = start.x !== end.x && (start.x - x) * (end.x - x) <= 0;
        const share = (x - start.x) / (end.x - start.x);
        const y = start.y + share * (end.y - start.y);
        return isCrossed ? [side === "top" ? y - half : y + half] : [];
      });
    });
  });
  return side === "top" ? Math.min(...crossings) : Math.max(...crossings);
}

/** The bare canvas between one circle of an event and the bus, and its card. */
function _getClearances({
  drawing,
  circle,
  index,
  reading,
}: Readonly<{
  drawing: StockDrawing;
  circle: Element;
  index: number;
  reading: Reading;
}>): {
  bus: number;
  card: number;
} {
  const [cx, cy, r] = ["cx", "cy", "r"].map((name) => {
    return Number(circle.getAttribute(name));
  });
  const [capsule] = drawing.all("[data-bus-capsule]");
  const [panel] = drawing.all(
    `[data-bus-endpoint="producers.${index}"] :is(rect, [data-rough-box])`,
  );
  const bus = _getLines({ shape: capsule, reading });
  const card = _getLines({ shape: panel, reading });
  // Across the whole circle, because a wandering line may slope under it.
  const gaps = [-0.5, -0.2, -0.05, 0, 0.05, 0.2, 0.5].map((share) => {
    const x = cx + share * r;
    const reach = r * Math.sqrt(1 - share ** 2);
    return {
      bus: _getEdgeAt({ lines: bus, x, side: "top" }) - (cy + reach),
      card: cy - reach - _getEdgeAt({ lines: card, x, side: "bottom" }),
    };
  });
  const getLeast = (part: "bus" | "card") => {
    return Math.min(
      ...gaps.map((gap) => {
        return gap[part];
      }),
    );
  };
  return { bus: getLeast("bus"), card: getLeast("card") };
}

/** Hand-drawn themes whose lines wander elsewhere than the shared rows. */
const SEEDED_ROWS = [1, 3, 7, 11].map((seed) => {
  const profile = { roughness: 3, bowing: 10, seed, randomness: 10 };
  return makeClassicExtreme(`wildest-seed-${seed}`, {
    sketch: { shape: profile, box: profile },
    stroke: { scale: 3 },
  });
});

test("an event touches the painted bus on its last frame, not before", () => {
  [...THEME_ROWS, ...SEEDED_ROWS].forEach((extreme) => {
    TRIPS.forEach((frames, index) => {
      frames.forEach((frame) => {
        const drawing = readBus({ frame, extreme });
        // The halo comes first, while there is room for one.
        const [dot, ...halos] = drawing
          .all("[data-bus-ingress] circle")
          .reverse();
        // Lines without a curve can only be painted one way.
        const hasCurves = drawing
          .all("[data-bus-capsule] path, [data-bus-endpoint] path")
          .some((path) => {
            return path.getAttribute("d")!.includes("C");
          });
        READINGS.slice(hasCurves ? 0 : 1).forEach((reading) => {
          const where = { drawing, index, reading };
          const gap = _getClearances({ ...where, circle: dot });
          const label =
            `${extreme.name} f${frame} ${reading}: ` +
            `${gap.bus} over the bus, ${gap.card} under the card`;
          const isLast = frame === frames.at(-1);
          assert.ok(isLast ? Math.abs(gap.bus) < 0.01 : gap.bus > 0.01, label);
          const isFirst = frame === frames[0];
          assert.ok(isFirst ? Math.abs(gap.card) < 0.01 : gap.card > 0, label);
          halos.forEach((circle) => {
            const room = _getClearances({ ...where, circle });
            assert.ok(Math.min(room.bus, room.card) > -0.01, `${label}, halo`);
          });
        });
      });
    });
  });
  // The halo is still there on the way.
  assert.equal(
    readBus({ frame: 52 }).all("[data-bus-ingress] circle").length,
    2,
  );
});

test("a glowing halo closes in before its glow reaches the bus", () => {
  const radii = getQuarterFrames(40, 63).flatMap((frame) => {
    const drawing = readBus({ frame, extreme: BLURRED_HALO });
    const circles = drawing.all("[data-bus-ingress] circle");
    const dot = circles.at(-1)!;
    const room = Math.min(
      Number(dot.getAttribute("cy")) - 193.5,
      276.5 - Number(dot.getAttribute("cy")),
    );
    return circles.slice(0, -1).map((halo) => {
      const radius = Number(halo.getAttribute("r"));
      assert.ok(radius > Number(dot.getAttribute("r")), `f${frame}`);
      assert.ok(radius + 1.5 * 12 <= room + 0.001, `f${frame}: ${radius}`);
      return radius;
    });
  });
  assert.ok(radii.length > 0);
});

test("every card's outline stays on its card, clear of the bus", () => {
  THEME_ROWS.forEach((extreme) => {
    BUS_INPUTS.forEach(([name, input]) => {
      const drawing = readBus({ frame: 150, input, extreme });
      const label = `${extreme.name}: ${name}`;
      assert.deepEqual(getCutPaint(drawing), [], label);
      const bus = drawing.ink(drawing.all("[data-bus-capsule]")[0])!;
      drawing.all("[data-bus-endpoint]").forEach((endpoint) => {
        const widths = Array.from(endpoint.querySelectorAll("rect, path")).map(
          (shape) => {
            return Number(shape.getAttribute("stroke-width") ?? 0);
          },
        );
        const reach = STRAY + Math.max(...widths) / 2;
        const isProducer = endpoint
          .getAttribute("data-bus-endpoint")!
          .startsWith("producers");
        const top = isProducer ? 121 : 418;
        const ink = drawing.ink(endpoint)!;
        assert.ok(ink.top >= top - reach, `${label}: ${ink.top}`);
        assert.ok(ink.bottom <= top + 72 + reach, `${label}: ${ink.bottom}`);
        assert.ok(ink.right - ink.left <= 120 + 2 * reach, label);
        assert.ok(isProducer ? ink.bottom < bus.top : ink.top > bus.bottom);
      });
    });
  });
});

test("every stem reaches both of its ends under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    const drawing = readBus({ frame: 150, extreme });
    const bus = drawing.ink(drawing.all("[data-bus-capsule]")[0])!;
    // Two hand-drawn lines may each stray, so they meet within both strays.
    const slack = 1 + 2 * STRAY;
    drawing.all("[data-bus-stem]").forEach((stem) => {
      const name = stem.getAttribute("data-bus-stem")!;
      const card = drawing.ink(
        drawing.all(`[data-bus-endpoint="${name}"]`)[0],
      )!;
      const ink = drawing.ink(stem)!;
      const gaps = name.startsWith("producers")
        ? [ink.top - card.bottom, bus.top - ink.bottom]
        : [ink.top - bus.bottom, card.top - ink.bottom];
      gaps.forEach((gap) => {
        assert.ok(Math.abs(gap) <= slack, `${extreme.name} ${name}: ${gap}`);
      });
    });
  });
});

test("names and numbers never meet, however loose their letters are", () => {
  makeTrackedExtremes(["3xs"]).forEach((extreme) => {
    BUS_INPUTS.forEach(([name, input]) => {
      const drawing = readBus({ frame: 150, input, extreme });
      const label = `${extreme.name}: ${name}`;
      assert.deepEqual(getMeetingTexts(drawing), [], label);
      assert.deepEqual(getCutPaint(drawing), [], label);
    });
  });
});

test("every part is plainly seen on the frame it appears on", () => {
  MOTION_ROWS.forEach((extreme) => {
    const read = (frame: number) => {
      return readBus({ frame, extreme });
    };
    const faint = getFaintArrivals({
      frames: getQuarterFrames(11, 39),
      selector: "text, [data-bus-stem], [data-bus-capsule]",
      read,
    });
    assert.deepEqual(faint, [], extreme.name);
    const heading = (frame: number) => {
      const drawing = read(frame);
      return drawing.opacity(drawing.all("text")[0]);
    };
    assert.equal(heading(11.75), 0, extreme.name);
    assert.ok(heading(12) >= 0.3, extreme.name);
  });
});
