/** Sediment keeps clear of everything however a theme draws and moves. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { assertClearSediment } from "./assertClearSediment";
import {
  getBoxFromPoints,
  getInkBox,
  getMarkedShapes,
  getReachAtX,
  isInkInBox,
  isTouching,
} from "./SedimentPaint";
import { getFrames, getSedimentFacts, INPUTS } from "./sedimentStage";

const PAINT_THEMES = [
  "avandar",
  "heavy-lines",
  "rough-lines",
  "wildest-lines",
  "widest-default-stroke",
  "widest-strokes",
  "widest-rough-strokes",
  "thinnest-strokes",
  "reversing-travel",
  "overshooting-travel",
  "slowest-everything",
  "fast-tempo",
];

/**
 * Fine steps from the fastest theme's first contact to the slowest one's
 * last: the steward steps back, the load parts, the deposit settles and the
 * export crosses the exit. Coarse steps around them.
 */
function _getContactFrames(step: number): number[] {
  return [
    ...getFrames({ from: 0, to: 40, step: 5 }),
    ...getFrames({ from: 45, to: 114, step }),
    ...getFrames({ from: 116, to: 134, step: 2 }),
  ];
}

/** The split load meets everything there is, so it is read the finest. */
const CONTACTS = [
  { name: "default", frames: _getContactFrames(0.25) },
  { name: "stone-bund-0-true", frames: _getContactFrames(0.5) },
  { name: "vegetated-strip-8-true", frames: _getContactFrames(0.5) },
];

PAINT_THEMES.forEach((themeName) => {
  CONTACTS.forEach(({ name, frames }) => {
    test(`sediment stays on the hill and off everything else: ${themeName}, ${name}`, () => {
      frames.forEach((frame) => {
        assertClearSediment({
          facts: getSedimentFacts({ frame, input: INPUTS[name], themeName }),
          context: `${name} f${frame}`,
        });
      });
    });
  });
});

PAINT_THEMES.forEach((themeName) => {
  test(`the exit arrow is clear of the sediment under it: ${themeName}`, () => {
    ["default", "stone-bund-0-true"].forEach((name) => {
      getFrames({ from: 60, to: 150 }).forEach((frame) => {
        const { drawn, sedimentInk } = getSedimentFacts({
          frame,
          input: INPUTS[name],
          themeName,
        });
        const boxes = getMarkedShapes({
          frame: drawn,
          marker: "data-export-arrow",
        }).map(getInkBox);
        sedimentInk.forEach((shape) => {
          assert.ok(
            !boxes.some((box) => {
              return isInkInBox({ shape, box });
            }),
            `${name} f${frame}: the arrow meets the sediment`,
          );
        });
      });
    });
  });
});

PAINT_THEMES.forEach((themeName) => {
  test(`the exit arrow is clear of the tray and of the exit's name: ${themeName}`, () => {
    const input = INPUTS.default;
    const { drawn } = getSedimentFacts({ frame: 150, input, themeName });
    const arrows = getMarkedShapes({
      frame: drawn,
      marker: "data-export-arrow",
    });
    const trays = getMarkedShapes({ frame: drawn, marker: "data-export-tray" });
    const surfaceEdges = getMarkedShapes({
      frame: drawn,
      marker: "data-slope-surface",
    }).filter(({ halfStroke }) => {
      return halfStroke > 0;
    });
    assert.ok(surfaceEdges.length > 0, "no edge behind the slope");
    const name = drawn.texts.find(propEq("label", input.copy.boundary));
    assert.ok(arrows.length > 0 && trays.length > 0 && name);
    const nameBox = getBoxFromPoints([
      { x: name.left, y: name.top },
      { x: name.right, y: name.bottom },
    ]);
    arrows.forEach((arrow) => {
      assert.ok(!isInkInBox({ shape: arrow, box: nameBox }), "name");
      trays.forEach((tray) => {
        assert.ok(!isInkInBox({ shape: tray, box: getInkBox(arrow) }), "tray");
      });
      surfaceEdges.forEach((edge) => {
        assert.ok(!isTouching({ shape: arrow, other: edge }), "surface");
      });
    });
  });
});

/** The most of a treatment's width that its own outline may take. */
const MOST_OUTLINE = 0.25;

PAINT_THEMES.forEach((themeName) => {
  test(`heavy lines leave the exit and the treatment legible: ${themeName}`, () => {
    const { drawn, treatment } = getSedimentFacts({ frame: 150, themeName });
    const [exits, trays, parts] = [
      "data-exit",
      "data-export-tray",
      "data-treatment",
    ].map((marker) => {
      return getMarkedShapes({ frame: drawn, marker });
    });
    const exitEnd = Math.max(...exits.map(getInkBox).map(prop("right")));
    const trayStart = Math.min(...trays.map(getInkBox).map(prop("left")));
    assert.ok(exitEnd < trayStart, `exit to ${exitEnd}, tray at ${trayStart}`);
    parts.forEach(({ halfStroke }) => {
      const share = (2 * halfStroke) / (treatment.right - treatment.left);
      assert.ok(share <= MOST_OUTLINE, `an outline takes ${share}`);
    });
  });
});

/** How far down the neck the line of the head may reach. */
const NECK = 6;

PAINT_THEMES.forEach((themeName) => {
  test(`the steward keeps their head over their shoulders: ${themeName}`, () => {
    const { drawn } = getSedimentFacts({ frame: 150, themeName });
    const [heads, bodies] = ["data-steward-head", "data-steward-body"].map(
      (marker) => {
        return getMarkedShapes({ frame: drawn, marker });
      },
    );
    const chin = Math.max(...heads.map(getInkBox).map(prop("bottom")));
    const neck = Math.min(...bodies.map(prop("top")));
    assert.ok(chin <= neck + NECK, `the head reaches ${chin - neck} down`);
  });
});

/** Clear air the eye needs between the treatment and what passes over it. */
const LEAST_AIR = 3.5;

PAINT_THEMES.forEach((themeName) => {
  test(`sediment passes over the treatment with air between: ${themeName}`, () => {
    ["vegetated-strip-0-true", "stone-bund-0-true"].forEach((name) => {
      const input = INPUTS[name];
      const gaps = getFrames({ from: 45, to: 120 }).flatMap((frame) => {
        const { drawn, sedimentInk } = getSedimentFacts({
          frame,
          input,
          themeName,
        });
        const inks = getMarkedShapes({
          frame: drawn,
          marker: "data-treatment",
        }).map(getInkBox);
        const top = Math.min(...inks.map(prop("top")));
        const right = Math.max(...inks.map(prop("right")));
        const undersides = sedimentInk.flatMap((shape) => {
          return getReachAtX({ shape, x: right })?.bottom ?? [];
        });
        return undersides.length === 0 ? [] : [top - Math.max(...undersides)];
      });
      assert.ok(gaps.length > 0, `${name}: nothing passes`);
      assert.ok(
        Math.min(...gaps) >= LEAST_AIR,
        `${name}: ${Math.min(...gaps)} units of air`,
      );
    });
  });
});
