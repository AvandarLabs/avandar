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
} from "./SedimentPaint";
import { getFrames, getSedimentFacts, INPUTS } from "./sedimentStage";

const PAINT_THEMES = [
  "avandar",
  "heavy-lines",
  "rough-lines",
  "wildest-lines",
  "reversing-travel",
  "overshooting-travel",
  "slowest-everything",
  "fast-tempo",
];

/**
 * Whole frames, and the first ones of the run finely: a sudden curve reaches
 * the steward within a frame or two.
 */
const FRAMES = getFrames({ from: 40, to: 134 }).flatMap((frame) => {
  return frame >= 45 && frame <= 64 ? [frame, frame + 0.5] : [frame];
});

PAINT_THEMES.forEach((themeName) => {
  ["default", "stone-bund-0-true", "vegetated-strip-8-true"].forEach((name) => {
    test(`sediment stays on the hill and off everything else: ${themeName}, ${name}`, () => {
      FRAMES.forEach((frame) => {
        assertClearSediment({
          facts: getSedimentFacts({ frame, input: INPUTS[name], themeName }),
          context: `${name} f${frame}`,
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
    });
  });
});

/** Clear air the eye needs between the treatment and what passes over it. */
const LEAST_AIR = 3.5;

PAINT_THEMES.forEach((themeName) => {
  test(`sediment passes over the treatment with air between: ${themeName}`, () => {
    ["vegetated-strip-0-true", "stone-bund-0-true"].forEach((name) => {
      const input = INPUTS[name];
      const gaps = getFrames({ from: 45, to: 120 }).flatMap((frame) => {
        const { drawn, exported } = getSedimentFacts({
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
        const [ribbon] = getMarkedShapes({
          frame: drawn,
          marker: "data-exported-ribbon",
        });
        const reach =
          exported && getReachAtX({ shape: ribbon, x: right })?.bottom;
        return reach === undefined ? [] : [top - reach];
      });
      assert.ok(gaps.length > 0, `${name}: nothing passes`);
      assert.ok(
        Math.min(...gaps) >= LEAST_AIR,
        `${name}: ${Math.min(...gaps)} units of air`,
      );
    });
  });
});
