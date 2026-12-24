import assert from "node:assert/strict";
import test from "node:test";
import { DATA_PIPELINE_DEFAULT_INPUT } from "../../../presets/DataPipeline/DataPipeline.fixtures";
import { makeInput, readPipeline } from "./pipelineDrawing";
import {
  BLURRED_HALO,
  getCutPaint,
  getFaintArrivals,
  getLetters,
  getMeetingTexts,
  makeTrackedExtremes,
  MOTION_ROWS,
} from "./stockBounds";
import { getQuarterFrames, joinInk, THEME_ROWS } from "./stockDrawing";

/** Where films cut the last card out of the picture. */
const APERTURE = { left: 723, top: 205, bottom: 412 };
/** How far a hand-drawn outline strays, on top of half its width. */
const STRAY = 1.5;

test("no line and no marker ever enters the place films cut out", () => {
  const frames = [101, ...getQuarterFrames(104, 106), 108, 128, 139.5, 150];
  THEME_ROWS.forEach((extreme) => {
    frames.forEach((frame) => {
      const drawing = readPipeline(frame, DATA_PIPELINE_DEFAULT_INPUT, extreme);
      const parts = drawing.all(
        "[data-pipeline-connector], [data-pipeline-meter], " +
          "[data-pipeline-marker]",
      );
      assert.ok(parts.length >= 4);
      parts.forEach((part) => {
        const ink = drawing.ink(part)!;
        const isInside =
          ink.right > APERTURE.left + 0.001 &&
          ink.top < APERTURE.bottom &&
          ink.bottom > APERTURE.top;
        const label = `${extreme.name} f${frame}: ${ink.right} ${ink.top}`;
        assert.equal(isInside, false, label);
      });
    });
  });
});

test("a marker and its halo stay between the two cards", () => {
  THEME_ROWS.forEach((extreme) => {
    [59, 80, 101].forEach((departure, index) => {
      const frames = [
        ...getQuarterFrames(departure, departure + 1),
        departure + 2.5,
        ...getQuarterFrames(departure + 4, departure + 5),
        departure + 7,
      ];
      frames.forEach((frame) => {
        const drawing = readPipeline(
          frame,
          DATA_PIPELINE_DEFAULT_INPUT,
          extreme,
        );
        const [marker] = drawing.all("[data-pipeline-marker]");
        const ink = marker && drawing.ink(marker);
        if (ink) {
          const cardEnd = 64 + index * 220 + 172;
          const label = `${extreme.name} f${frame}: ${ink.left} ${ink.right}`;
          assert.ok(ink.left >= cardEnd, label);
          assert.ok(ink.right <= cardEnd + 48, label);
        }
      });
    });
  });
  // The halo is still there on the way.
  const underway = readPipeline(61);
  assert.equal(underway.all("[data-pipeline-marker] circle").length, 2);
});

test("a glowing halo closes in before its glow reaches a card", () => {
  const radii = getQuarterFrames(59, 64).flatMap((frame) => {
    const drawing = readPipeline(
      frame,
      DATA_PIPELINE_DEFAULT_INPUT,
      BLURRED_HALO,
    );
    const circles = drawing.all("[data-pipeline-marker] circle");
    const dot = circles.at(-1)!;
    const room = Math.min(
      Number(dot.getAttribute("cx")) - 237,
      283 - Number(dot.getAttribute("cx")),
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

test("every card's outline stays on its card under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    [90, 150].forEach((frame) => {
      const drawing = readPipeline(frame, DATA_PIPELINE_DEFAULT_INPUT, extreme);
      assert.deepEqual(getCutPaint(drawing), [], `${extreme.name} f${frame}`);
      drawing.all("[data-pipeline-stage]").forEach((stage, index) => {
        const outlines = Array.from(stage.querySelectorAll("path, rect"));
        const reach =
          STRAY +
          Math.max(
            ...outlines.map((outline) => {
              return Number(outline.getAttribute("stroke-width") ?? 0) / 2;
            }),
          );
        const ink = joinInk(
          outlines.map((outline) => {
            return drawing.ink(outline)!;
          }),
        );
        const x = 64 + index * 220;
        const label = `${extreme.name} f${frame}: ${JSON.stringify(ink)}`;
        assert.ok(ink.left >= x - reach, label);
        assert.ok(ink.right <= x + 172 + reach, label);
        assert.ok(ink.top >= 206 - reach, label);
        assert.ok(ink.bottom <= 411 + reach, label);
      });
    });
  });
});

test("INPUT and OUTPUT never meet, however large and loose they are", () => {
  makeTrackedExtremes(["sm"]).forEach((extreme) => {
    [1, 2, 3, 4].forEach((count) => {
      const drawing = readPipeline(150, makeInput(count), extreme);
      const label = `${extreme.name}: ${count}`;
      const meeting = getMeetingTexts(drawing).filter((pair) => {
        return /INPUT|OUTPUT/u.test(pair);
      });
      assert.deepEqual(meeting, [], label);
      getLetters(drawing)
        .filter((letters) => {
          return /PUT$/u.test(letters.label);
        })
        .forEach(({ left, right }) => {
          assert.ok(left >= 0 && right <= 960, `${label}: ${left} ${right}`);
        });
    });
  });
});

test("every part is plainly seen on the frame it appears on", () => {
  MOTION_ROWS.forEach((extreme) => {
    const read = (frame: number) => {
      return readPipeline(frame, DATA_PIPELINE_DEFAULT_INPUT, extreme);
    };
    const faint = getFaintArrivals({
      frames: getQuarterFrames(11, 43),
      selector: "text, [data-pipeline-connector]",
      read,
    });
    assert.deepEqual(faint, [], extreme.name);
    const getFirstLabel = (frame: number) => {
      const drawing = read(frame);
      const [label] = drawing
        .all('[data-pipeline-stage="0"] text')
        .filter(({ textContent }) => {
          return textContent === "Collect";
        });
      return drawing.opacity(label);
    };
    assert.equal(getFirstLabel(15.75), 0, extreme.name);
    assert.ok(getFirstLabel(16) >= 0.3, extreme.name);
  });
});
