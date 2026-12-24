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
  THEME_ROWS,
} from "../../DataPipeline/__tests__/stockDrawing";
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

test("an event and its halo stay between the card and the bus", () => {
  THEME_ROWS.forEach((extreme) => {
    TRIPS.forEach((frames, index) => {
      frames.forEach((frame) => {
        const drawing = readBus({ frame, extreme });
        const mark = drawing.ink(drawing.all("[data-bus-ingress]")[0])!;
        const bus = drawing.ink(drawing.all("[data-bus-capsule]")[0])!;
        const [box] = drawing.all(
          `[data-bus-endpoint="producers.${index}"] :is(rect, [data-rough-box])`,
        );
        const card = drawing.ink(box)!;
        const label = `${extreme.name} f${frame}`;
        assert.ok(
          mark.bottom <= bus.top + 0.001,
          `${label}: ${mark.bottom - bus.top} into the bus`,
        );
        assert.ok(
          mark.top >= card.bottom - 0.001,
          `${label}: ${card.bottom - mark.top} into the card`,
        );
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
