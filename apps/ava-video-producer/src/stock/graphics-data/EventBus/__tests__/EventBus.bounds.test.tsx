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

/** The painted edge of a box straight above or below the middle of an event. */
function _getEdgeAt({
  shape,
  x,
  side,
}: Readonly<{ shape: Element; x: number; side: "top" | "bottom" }>): number {
  const lines = shape.matches("rect")
    ? [shape]
    : Array.from(shape.querySelectorAll('path[stroke]:not([stroke="none"])'));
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

/** Hand-drawn themes whose lines wander elsewhere than the shared rows. */
const SEEDED_ROWS = [1, 3, 7, 11].map((seed) => {
  const profile = { roughness: 3, bowing: 10, seed, randomness: 10 };
  return makeClassicExtreme(`wildest-seed-${seed}`, {
    sketch: { shape: profile, box: profile },
    stroke: { scale: 3 },
  });
});

test("an event leaves its card and lands on the bus as they are drawn", () => {
  [...THEME_ROWS, ...SEEDED_ROWS].forEach((extreme) => {
    TRIPS.forEach((frames, index) => {
      frames.forEach((frame) => {
        const drawing = readBus({ frame, extreme });
        const [group] = drawing.all("[data-bus-ingress]");
        const mark = drawing.ink(group)!;
        const x = (mark.left + mark.right) / 2;
        const [capsule] = drawing.all("[data-bus-capsule]");
        const [card] = drawing.all(
          `[data-bus-endpoint="producers.${index}"] :is(rect, [data-rough-box])`,
        );
        const bus = _getEdgeAt({ shape: capsule, x, side: "top" });
        const port = _getEdgeAt({ shape: card, x, side: "bottom" });
        const label = `${extreme.name} f${frame}`;
        assert.ok(mark.bottom <= bus + 0.05, `${label}: ${mark.bottom - bus}`);
        assert.ok(mark.top >= port - 0.05, `${label}: ${port - mark.top}`);
        if (frame === frames.at(-1)) {
          assert.ok(bus - mark.bottom < 0.05, `${label}: short of the bus`);
        }
        if (frame === frames[0]) {
          assert.ok(mark.top - port < 0.05, `${label}: off its card`);
        }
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
