import assert from "node:assert/strict";
import test from "node:test";
import {
  getPaintedInkFromMarkup,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  GAP,
  getMarkInks,
  getPointNames,
  GRID_BOXES,
  REGISTRATION_INPUTS,
  registrationStage,
} from "./registrationStage";

const { draw } = registrationStage;

/** The inputs whose marks all stand apart from each other in both grids. */
const APART = [
  "default",
  "minimum",
  "dense",
  "corners",
  "stretched",
  "negativeOffsets",
  "fourWithoutPairs",
] as const;

test("the points of the first grid stand on their places on every frame", () => {
  APART.forEach((name) => {
    const input = REGISTRATION_INPUTS[name];
    const expected = getPointNames({ input, grid: "source" });
    const looks = getQuarterFrames({ from: 12, to: 179 }).map((frame) => {
      const markup = draw({ input, frame });
      const inks = getMarkInks({ markup, box: GRID_BOXES.source });
      const middles = [
        ...new Set(
          inks.map((ink) => {
            const x = (ink.left + ink.right) / 2;
            const y = (ink.top + ink.bottom) / 2;
            return `${x.toFixed(2)},${y.toFixed(2)}`;
          }),
        ),
      ];
      assert.deepEqual(
        middles.sort(),
        [...expected].sort(),
        `${name} ${frame}`,
      );
      return JSON.stringify(inks);
    });
    assert.equal(new Set(looks).size, 1, `${name} changes a point`);
  });
});

test("no ink of a point or a line is between the grids on any frame", () => {
  const { default: usual, changed, dense, stretched } = REGISTRATION_INPUTS;
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      [usual, changed, dense, stretched].forEach((input) => {
        const frames = getQuarterFrames({ from: 0, to: 179 }).filter(
          (frame) => {
            // Quarter frames where something moves, whole ones elsewhere.
            return (
              Number.isInteger(frame) ||
              (themeName === "classic" && frame > 46 && frame < 111)
            );
          },
        );
        frames.forEach((frame) => {
          const markup = draw({ input, frame, themeName });
          const inks = getPaintedInkFromMarkup(markup).filter((ink) => {
            return isOverlapping(ink, GAP);
          });
          assert.deepEqual(inks, [], `${themeName} f${frame}`);
        });
      });
    },
  );
});
